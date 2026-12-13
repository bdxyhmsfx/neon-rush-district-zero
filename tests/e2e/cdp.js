import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

export function browserPath(name) {
  const candidates = name === 'edge' ? [
    process.env.NEON_EDGE,
    join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
    join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Microsoft/Edge/Application/msedge.exe'),
  ] : [
    process.env.NEON_CHROME,
    join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe'),
    join(process.env.LOCALAPPDATA ?? '', 'Google/Chrome/Application/chrome.exe'),
  ];
  return candidates.find((file) => file && existsSync(file));
}

export async function launch(browser, width = 1280, height = 720, { software = true } = {}) {
  const directory = resolve('test-results/profiles');
  await mkdir(directory, { recursive: true });
  const tempRoot = await realpath(directory);
  const profile = await mkdtemp(join(tempRoot, 'neon-rush-test-'));
  // Windows Edge can hand off the launch to a separate process, closing the
  // original stdio pipes. Use its private test profile's local CDP endpoint.
  const useSocket = process.platform === 'win32' && /msedge\.exe$/i.test(browser)
    && typeof WebSocket === 'function';
  let socket;
  const args = [
    '--headless=new', ...(useSocket ? ['--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1'] : ['--remote-debugging-pipe']), '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-default-apps', '--disable-extensions',
    ...(useSocket ? [] : ['--no-sandbox', '--disable-gpu-sandbox']),
    ...(software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []),
    '--autoplay-policy=no-user-gesture-required', '--window-size=' + width + ',' + height,
    '--user-data-dir=' + profile, 'about:blank',
  ];
  const child = spawn(browser, args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], windowsHide: true });
  let stderr = '';
  let received = '';
  let nextId = 0;
  let closed = false;
  const pending = new Map();
  const listeners = new Map();
  child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-3500); });
  child.stdio[3].on('error', () => {});
  child.stdio[4].on('error', () => {});
  let finish;
  const exit = new Promise((resolve) => {
    finish = () => {
      closed = true;
      for (const item of pending.values()) {
        clearTimeout(item.timer);
        item.reject(new Error('Browser disconnected: ' + stderr));
      }
      pending.clear();
      resolve();
    };
    child.once('error', (error) => { stderr += error.message; finish(); });
    if (!useSocket) child.once('exit', finish);
  });

  child.stdio[4].setEncoding('utf8');
  function receive(chunk) {
    received += chunk;
    let delimiter;
    while ((delimiter = received.indexOf('\0')) !== -1) {
      const event = JSON.parse(received.slice(0, delimiter));
      received = received.slice(delimiter + 1);
      if (event.id) {
        const item = pending.get(event.id);
        if (!item) continue;
        pending.delete(event.id);
        clearTimeout(item.timer);
        if (event.error) item.reject(new Error(event.error.message));
        else item.resolve(event.result);
      } else if (event.method) {
        for (const listener of listeners.get(event.method) ?? []) listener(event.params);
      }
    }
  }
  if (!useSocket) child.stdio[4].on('data', receive);

  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      if (closed) return reject(new Error('Browser closed: ' + stderr));
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Timeout in ' + method + ': ' + stderr));
      }, 25000);
      pending.set(id, { resolve, reject, timer });
      const payload = JSON.stringify({ id, method, params, sessionId });
      if (useSocket) socket.send(payload);
      else child.stdio[3].write(payload + '\0');
    });
  }

  async function close() {
    if (useSocket && socket?.readyState !== WebSocket.OPEN) finish();
    if (!closed) {
      await Promise.race([send('Browser.close').catch(() => {}), delay(1500)]);
      if (!closed) await Promise.race([exit, delay(1200)]);
      if (!closed && useSocket) {
        socket.close();
        finish();
      }
      if (!closed) child.kill();
      await exit;
    }
    if (useSocket && child.exitCode === null && !child.killed) child.kill();
    const resolved = await realpath(profile);
    const subpath = relative(tempRoot, resolved);
    if (!isAbsolute(subpath) && /^neon-rush-test-[\w-]+$/.test(subpath)) {
      await rm(resolved, { recursive: true, force: true, maxRetries: 4, retryDelay: 300 });
    }
  }

  try {
    if (useSocket) {
      const endpoint = await waitFor(async () => {
        const raw = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
        const [port, path] = raw.trim().split(/\r?\n/);
        if (/^\d+$/.test(port) && /^\/devtools\/browser\/[\w-]+$/.test(path)) {
          return 'ws://127.0.0.1:' + port + path;
        }
      }, 12000);
      socket = new WebSocket(endpoint);
      socket.addEventListener('close', finish);
      socket.addEventListener('message', ({ data }) => receive(data + '\0'));
      await new Promise((resolve, reject) => {
        socket.addEventListener('open', resolve, { once: true });
        socket.addEventListener('error', () => reject(new Error('Edge CDP connection failed')), { once: true });
      });
    }
    const version = await send('Browser.getVersion');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params = {}) => send(method, params, sessionId);
    await call('Page.enable');
    await call('Runtime.enable');
    const errors = [];
    listeners.set('Runtime.exceptionThrown', [(event) => {
      errors.push(event.exceptionDetails.exception?.description ?? event.exceptionDetails.text);
    }]);
    listeners.set('Runtime.consoleAPICalled', [(event) => {
      if (event.type === 'error') errors.push(event.args.map((arg) => arg.description ?? arg.value).join(' '));
    }]);
    await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

    return {
      call, close, version, errors,
      async open(file) {
        await call('Page.navigate', { url: pathToFileURL(file).href });
      },
      async eval(expression) {
        const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
        return result.result.value;
      },
      async screenshot(file) {
        const png = await call('Page.captureScreenshot', { format: 'png', fromSurface: true });
        await writeFile(file, Buffer.from(png.data, 'base64'));
      },
      async key(key, code, pressed, virtual) {
        await call('Input.dispatchKeyEvent', {
          type: pressed ? 'rawKeyDown' : 'keyUp', key, code, windowsVirtualKeyCode: virtual,
          location: code.startsWith('Numpad') ? 3 : 0,
        });
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}

export async function waitFor(probe, timeout = 11000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await probe();
    if (value) return value;
    await delay(100);
  }
  throw new Error('Timed out while waiting for the game page');
}

