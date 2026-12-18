import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

const api = 'http://127.0.0.1:3120';
export default defineConfig({
  plugins: [react(), tailwind()],
  server: {
    host: '127.0.0.1',
    proxy: { '/api': api, '/media': api, '/ws': { target: api, ws: true } },
  },
  build: { chunkSizeWarningLimit: 900 },
});
