// Configuración de Vite (la herramienta que empaqueta la app).
// base: './' hace que la app funcione en cualquier dirección (GitHub Pages, Netlify, local...).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { cpSync, mkdirSync } from 'node:fs';

// Fase 7: el motor de MediaPipe (WebAssembly) se copia desde node_modules a la carpeta publicada,
// para que la app lo sirva ella misma (no se descarga nada de servidores de Google).
// El modelo de IA (pose_landmarker_full.task) está en public/mediapipe/.
const copiarMediapipe = () => ({
  name: 'copiar-mediapipe',
  writeBundle(opciones) {
    const destino = `${opciones.dir}/mediapipe/wasm`;
    mkdirSync(destino, { recursive: true });
    for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
      cpSync(`node_modules/@mediapipe/tasks-vision/wasm/${f}`, `${destino}/${f}`);
    }
  },
});

// Con SINGLE=1 se genera un único archivo HTML (útil para vistas previas).
const single = process.env.SINGLE === '1';

export default defineConfig({
  base: './',
  plugins: [react(), copiarMediapipe(), ...(single ? [viteSingleFile()] : [])],
  build: { outDir: single ? 'dist-single' : 'dist' },
});
