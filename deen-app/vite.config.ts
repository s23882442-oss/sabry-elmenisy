/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json';

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    // GitHub Pages (Jekyll) يتجاهل الملفات التي تبدأ بشرطة سفلية
    rollupOptions: { output: { sanitizeFileName: (n: string) => n.replace(/[\0?*]/g, '').replace(/^_+/, '') } },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,woff2,woff,png,svg,json,mp3,ogg,txt,xml}'],
        // التفسير يُنزَّل عند أول استخدام فقط (لا يُحمَّل مع التطبيق)
        globIgnores: ['**/data/tafsir/**'],
        maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
        navigateFallback: 'index.html',
        importScripts: ['push-sw.js'], // إشعارات الأذان والتذكير والتطبيق مغلق
      },
      manifest: {
        name: 'ديني اليومي',
        short_name: 'ديني اليومي',
        description: 'رفيقك اليومي للصلاة والقرآن والذكر والدراسة',
        lang: 'ar',
        dir: 'rtl',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        // «مشاركة» من يوتيوب أو أي تطبيق ← ديني اليومي: يفتح الفيديو داخل التطبيق
        share_target: { action: './', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
        background_color: '#0f172a',
        theme_color: '#0f766e',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { environment: 'node', setupFiles: ['./src/test/setup.ts'] },
});
