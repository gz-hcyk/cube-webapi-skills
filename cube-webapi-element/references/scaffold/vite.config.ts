import path from 'node:path';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

// 验证壳专用：assets/core 是真相源，本目录 src 由 sync-scaffold.mjs 整树镜像生成。
// 仅用于 vue-tsc 类型检查与本地冒烟，禁止在本目录直接改业务代码——改动会随下次 sync 被覆盖。
const API_TARGET = process.env.VITE_API_TARGET || 'http://127.0.0.1:5052';

export default defineConfig({
  base: './',
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  plugins: [vue()],
  server: {
    port: 3003,
    host: '0.0.0.0',
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true },
      '/Auth': { target: API_TARGET, changeOrigin: true },
      '/Mfa': { target: API_TARGET, changeOrigin: true },
      '/Sso': { target: API_TARGET, changeOrigin: true },
      '/Cube': { target: API_TARGET, changeOrigin: true },
      '/cube': { target: API_TARGET, changeOrigin: true },
      '/Content': { target: API_TARGET, changeOrigin: true },
    },
  },
});
