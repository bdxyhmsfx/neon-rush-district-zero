import { browserPath, launch, waitFor } from './cdp.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const phase = process.argv[2] || 'after';
if (!['after','draft'].includes(phase)) throw Error('Baseline snapshots are archived. Choose draft or after.');
const folder = phase === 'draft' ? resolve('test-results/spring-draft') : resolve('docs/screenshots/pingfeng-spring', phase);
await mkdir(folder, { recursive: true });
const browser = await launch(browserPath('chrome'), 1920, 1080, { software:false });
const views = [null,-19,-12,1,18,57,118,173,208,214,218,223,232,244,285,302,310,322,350,371,392,408,418,460,535,603,664,725,810,878,955,1042,1088,1130,1160,1180,1270,1370,[223,410]];
const log = {};
try {
  await browser.call('Network.enable');
  await browser.call('Network.setBlockedURLs',{urls:['http://*','https://*']});
  await browser.open(resolve('dist-test/play.html'));
  await waitFor(()=>browser.eval('window.__raceTest?.inspect().rendered > 0'),25000);
  const art = opts => browser.eval('__raceTest.artView('+JSON.stringify({map:'pingfeng',quality:'medium',...opts})+')');
  await art({s:57});
  console.log(await browser.eval('(async()=> (await __raceTest.campusLandscape()).state)()'));
  for (const s of views) {
    const key=Array.isArray(s)?'duo':String(s??'menu');
    const opts=Array.isArray(s)?{mode:'duo',s:s[0],second:s[1]}:{s};
    log[key]=await art(opts);
    const { data } = await browser.call('Page.captureScreenshot',{format:'webp',quality:94,fromSurface:true});
    await writeFile(folder+'/'+key+'.webp',Buffer.from(data,'base64'));
    if (phase!=='draft' && [57,223,350,1130,'duo'].includes(Array.isArray(s)?key:s)){
      log[key].perf=await browser.eval('__raceTest.artBenchmark(75)');
      console.log(key,log[key].perf.calls);
    }
  }
  {
    for(const [key,opts] of Object.entries({
      library:{s:245,eye:[-163,8.5,-110],aim:[-174,9,-64],lens:42},
      field:{s:422,eye:[-45,13,-104],aim:[1,5,-115],lens:60},
      court:{s:244,eye:[-205,7,-84],aim:[-183,3,-105]},
      gate:{s:-25,lane:0}, boulevard:{s:1230,lane:0},
    })){
      log[key]=await art(opts);
      const {data}=await browser.call('Page.captureScreenshot',{format:'webp',quality:94,fromSurface:true});
      await writeFile(folder+'/'+key+'.webp',Buffer.from(data,'base64'));
    }
  }
  if (phase === 'after') {
    await art({});
    await browser.eval(`document.querySelector('#home [data-action="start"]').click();__raceTest.advance(205,true);`);
    log.drive = [];
    for (const station of [14,55,110,175,215,224,240,300,367,397,415,510,580,677,741,805,879,985,1075,1140,1225,1295,1410,1448]) {
      const frame = await browser.eval(`(() => {
        let status = __raceTest.inspect();
        for (let n=0; n<240; n++) {
          const {s} = status.karts[0];
          if (s >= ${station} && s < ${station+4}) break;
          __raceTest.advance(4,true,false);
          status = __raceTest.inspect();
        }
        __raceTest.advance(1,true);
        return __raceTest.inspect();
      })()`);
      if(Math.abs(frame.karts[0].s-station)>5) throw Error(JSON.stringify(frame.karts[0]));
      log.drive.push(frame);
      const {data}=await browser.call('Page.captureScreenshot',{format:'webp',quality:94,fromSurface:true});
      await writeFile(folder+'/drive-'+station+'.webp', Buffer.from(data,'base64'));
    }
    await browser.eval('__raceTest.advance(90,true)');
    log.lap = await browser.eval('__raceTest.inspect().karts[0].laps');
    console.log('Laps completed on drive', log.lap);
  }
  if(phase==='after'){
    for(const [map,s] of [['wallwatch',83],['neon',65]]){
      await art({map,s});
      const {data}=await browser.call('Page.captureScreenshot',{format:'webp',quality:94,fromSurface:true});
      await writeFile('test-results/spring-'+map+'.webp',Buffer.from(data,'base64'));
    }
  }
  if(browser.errors.length) throw Error(JSON.stringify(browser.errors));
  await writeFile(folder+'/views.json',JSON.stringify(log,null,2));
} finally { await browser.close(); }
