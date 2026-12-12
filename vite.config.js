import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  build: {
    chunkSizeWarningLimit: 750,
    // 单份 JavaScript 可同时用于静态网站与不依赖本地服务的展示文件。
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
