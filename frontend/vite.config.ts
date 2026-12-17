/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    // Em dev e nos testes, usa o código-fonte do pacote compartilhado.
    conditions: ['@deltask/source'],
  },
  server: {
    port: 5173,
    // Mesma origem para a API: o cookie de refresh SameSite=Strict funciona (ADR-005).
    proxy: { '/api': process.env.VITE_API_PROXY ?? 'http://localhost:3333' },
  },
  build: {
    rolldownOptions: {
      output: {
        // Separa as bibliotecas que mudam pouco, para o navegador manter em cache entre deploys.
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/,
            },
            { name: 'ui', test: /node_modules[\\/](radix-ui|@radix-ui|lucide-react|sonner)[\\/]/ },
            {
              name: 'data',
              test: /node_modules[\\/](zod|@tanstack|react-hook-form|@hookform)[\\/]/,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['src/tests/setup.ts'],
    css: false,
  },
});
