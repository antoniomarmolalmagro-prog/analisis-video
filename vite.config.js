// Configuración de Vite (la herramienta que empaqueta la app).
// base: './' hace que la app funcione en cualquier dirección (GitHub Pages, Netlify, local...).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Con SINGLE=1 se genera un único archivo HTML (útil para vistas previas).
const single = process.env.SINGLE === '1';

export default defineConfig({
  base: './',
  plugins: [react(), ...(single ? [viteSingleFile()] : [])],
  build: { outDir: single ? 'dist-single' : 'dist' },
});
