import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    host: true,
    // Enable DNS-rebinding bypass only when explicitly tunneling (VITE_ALLOW_TUNNEL=true)
    allowedHosts: process.env.VITE_ALLOW_TUNNEL === 'true' ? true : undefined,
  },
});
