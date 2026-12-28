import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { relaxCspForDev } from './csp.ts';
import { buildDefines } from './buildInfo.ts';

export default defineConfig({
  plugins: [react(), relaxCspForDev()],
  define: buildDefines(),
  server: { port: 5175, strictPort: true },
});
