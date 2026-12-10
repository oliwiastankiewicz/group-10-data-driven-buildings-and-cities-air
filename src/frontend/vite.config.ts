/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const proxy = {
  '/api': { target: process.env.OPEN_CITY_API_TARGET ?? 'http://127.0.0.1:8000', changeOrigin: true }
};

export default defineConfig({
  server: {
    proxy,
    fs: {
      allow: [
        fileURLToPath(new URL('.', import.meta.url)),
        fileURLToPath(new URL('../../data', import.meta.url)),
        fileURLToPath(new URL('../backend/data/pet/', import.meta.url))
      ]
    }
  },
  assetsInclude: ['**/*.tif'],
  preview: { proxy },
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true
  }
});
