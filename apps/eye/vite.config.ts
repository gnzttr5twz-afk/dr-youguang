import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/dr-youguang/eye/',
  server: { host: true },
  preview: { host: true, allowedHosts: true },
  build: { target: 'es2020' },
  test: {
    environment: 'node',
    globals: true,
  },
});
