// Fase 4: "Grabar revisión".
// Graba en un vídeo lo que se ve en el reproductor (con zoom y dibujos) y tu voz por el micrófono,
// mientras reproduces, paras, dibujas y explicas, como un vídeo de feedback para el cliente.

import { useCallback, useRef, useState } from 'react';
import { dibujarAnotacion, esVisible, factorEscala } from '../lib/draw.js';
import { pintarRotulo } from '../lib/exportar.js';

const TIPOS = [
  'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4;codecs=avc1,opus',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

export const revisionDisponible = typeof window !== 'undefined' && 'MediaRecorder' in window &&
  typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;

/** datosRef.current = { anotaciones, notas } (siempre los actuales). */
export function useRevision({ videoRef, datosRef }) {
  const [estado, setEstado] = useState('inactiva'); // 'inactiva' | 'grabando'
  const [segundos, setSegundos] = useState(0);
  const [error, setError] = useState(null);
  const r = useRef({});

  const iniciar = useCallback(async () => {
    setError(null);
    const v = videoRef.current;
    if (!v?.videoWidth) return;
    let mic;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      setError(e?.name === 'NotAllowedError'
        ? 'El navegador no tiene permiso para usar el micrófono. Pulsa el candado junto a la dirección y permite el micrófono.'
        : 'No se ha encontrado ningún micrófono.');
      return;
    }
    // Lienzo de grabación: como mucho 1280 px en el lado largo.
    const vw = v.videoWidth, vh = v.videoHeight;
    const s = Math.min(1, 1280 / Math.max(vw, vh));
    const W = Math.round((vw * s) / 2) * 2, H = Math.round((vh * s) / 2) * 2;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d', { alpha: false });

    const pintar = () => {
      r.current.raf = requestAnimationFrame(pintar);
      const video = videoRef.current;
      const lienzo = document.querySelector('.lienzo'), escenario = document.querySelector('.escenario');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      if (!video || !lienzo || !escenario) return;
      // Parte del vídeo que se ve ahora en pantalla (con el zoom aplicado).
      const L = lienzo.getBoundingClientRect(), E = escenario.getBoundingClientRect();
      const x0 = Math.max(L.left, E.left), y0 = Math.max(L.top, E.top);
      const x1 = Math.min(L.right, E.right), y1 = Math.min(L.bottom, E.bottom);
      if (x1 <= x0 || y1 <= y0) return;
      const sx = vw / L.width, sy = vh / L.height;
      const cx = (x0 - L.left) * sx, cy = (y0 - L.top) * sy, cw = (x1 - x0) * sx, ch = (y1 - y0) * sy;
      const f = Math.min(W / cw, H / ch);
      const ox = (W - cw * f) / 2, oy = (H - ch * f) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, cw * f, ch * f);
      ctx.clip();
      ctx.setTransform(f, 0, 0, f, ox - cx * f, oy - cy * f);
      ctx.drawImage(video, 0, 0, vw, vh);
      const k = factorEscala(vw, vh);
      const t = video.currentTime;
      for (const a of datosRef.current.anotaciones) {
        if (a.plantilla !== 'calibracion' && esVisible(a, t)) dibujarAnotacion(ctx, a, k, false, { w: vw, h: vh, t });
      }
      ctx.restore();
      // Si está en pausa justo sobre una nota, se muestra su texto.
      if (video.paused) {
        const notas = datosRef.current.notas.filter((n) => Math.abs(n.tiempo - t) < 0.06);
        if (notas.length) pintarRotulo(ctx, notas, W, H);
      }
    };
    pintar();

    const stream = cv.captureStream(30);
    mic.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    const mimeType = TIPOS.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 5e6 });
    const trozos = [];
    rec.ondataavailable = (e) => e.data.size && trozos.push(e.data);
    rec.start(1000);
    const inicio = Date.now();
    setSegundos(0);
    r.current = { ...r.current, rec, trozos, mic, stream, mimeType: rec.mimeType || mimeType,
      reloj: setInterval(() => setSegundos(Math.floor((Date.now() - inicio) / 1000)), 250) };
    setEstado('grabando');
  }, [videoRef, datosRef]);

  /** Termina la grabación. Devuelve { blob, extension } (o null si no se estaba grabando). */
  const detener = useCallback(() => new Promise((ok) => {
    const { rec, trozos, mic, stream, raf, reloj, mimeType } = r.current;
    if (!rec || rec.state === 'inactive') return ok(null);
    rec.onstop = () => {
      cancelAnimationFrame(raf);
      clearInterval(reloj);
      mic.getTracks().forEach((t) => t.stop());
      stream.getTracks().forEach((t) => t.stop());
      setEstado('inactiva');
      const tipo = (mimeType || 'video/webm').split(';')[0];
      ok({ blob: new Blob(trozos, { type: tipo }), extension: tipo.includes('mp4') ? 'mp4' : 'webm' });
    };
    rec.stop();
  }), []);

  return { estado, segundos, error, setError, iniciar, detener };
}
