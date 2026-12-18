import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'icons';
          }
          if (id.includes('/src/components/modals/') || id.includes('/src/components/chat/') || id.includes('/src/components/voice/') || id.includes('/src/components/backtest/')) {
            return 'modals-bundle';
          }
          if (id.includes('/src/components/dashboard/') || id.includes('/src/components/scanner/')) {
            return 'dashboard-bundle';
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true, // Listen on all addresses for mobile browser access
    allowedHosts: true, // Allow Cloudflare tunnel and mobile network hosts
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://127.0.0.1:8000',
        ws: true,
      },
    },
  },
  test: {
    globals: true,
    environment: 'node',
  },
});
