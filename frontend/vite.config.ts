import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // O navegador fala sempre com a mesma origem; em produção, o nginx faz este papel.
  server: { proxy: { '/api': 'http://localhost:3333' } },
  test: { environment: 'jsdom' },
});
