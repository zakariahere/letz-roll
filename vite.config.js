import { defineConfig } from 'vite';
// HMR off: many agents edit modules at once and every page load should be a clean one.
export default defineConfig({ server: { hmr: false, host: 'localhost', watch: { ignored: ['**/shots/**', '**/data/**'] } }, build: { target: 'es2022', chunkSizeWarningLimit: 3000 } });
