import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev: UI on :3000, API requests proxied to the server on :5000 (npm run dev only; Docker uses nginx).
export default defineConfig({
  plugins: [react()],
  server: { host: true, allowedHosts: true, port: 3000, proxy: { '/api': { target: process.env.VITE_API_URL || 'http://127.0.0.1:5000', changeOrigin: true } } },
});
