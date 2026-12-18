// Fase 4: utilidades para exportar.
// - pintarFotograma(): dibuja un fotograma del vídeo con sus dibujos encima (lo usan el vídeo, el PDF y la revisión).
// - exportarVideo(): crea un MP4 con los dibujos, que se PARA en cada nota o dibujo nuevo
//   mostrando el texto de la nota y, si es una nota de voz, reproduciendo el audio.
// Todo ocurre en el navegador con WebCodecs (el codificador de vídeo del propio Chrome/Edge/Safari).

import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { dibujarAnotacion, esVisible, factorEscala } from './draw.js';
import { leerAudio } from './audioDB.js';
import { formatTime } from './time.js';

export const exportarDisponible = typeof window !== 'undefined' && 'VideoEncoder' in window;

export const COLOR_PRIORIDAD = { principal: '#e5484d', secundaria: '#f5a524', positivo: '#30a46c' };
export const NOMBRE_PRIORIDAD = { principal: 'Corrección principal', secundaria: 'Corrección secundaria', positivo: 'Punto positivo' };

const FPS_SALIDA = 30;
const MUESTREO_AUDIO = 48000;

// ---------------------------------------------------------------------------
// Utilidades comunes
// ---------------------------------------------------------------------------

/** Crea un <video> oculto (independiente del reproductor) y espera a que tenga imagen. */
export async function videoAuxiliar(url) {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.src = url;
  await new Promise((ok, mal) => {
    v.onloadeddata = ok;
    v.onerror = () => mal(new Error('No se ha podido leer el vídeo.'));
  });
  return v;
}

/** Lleva el vídeo al instante t y espera a que el fotograma esté listo. */
export function buscar(video, t) {
  if (Math.abs(video.currentTime - t) < 1e-4 && video.readyState >= 2) return Promise.resolve();
  return new Promise((ok) => {
    const listo = () => { video.removeEventListener('seeked', listo); ok(); };
    video.addEventListener('seeked', listo);
    video.currentTime = t;
  });
}

/** Centro del fotograma que contiene el instante t (igual que hace el reproductor). */
export const centroFotograma = (t, fps, duracion) =>
  Math.max(0, Math.min(duracion - 0.001, (Math.floor(t * fps + 0.01) + 0.5) / fps));

/** Dibuja el fotograma actual del vídeo, escalado a W×H, con los dibujos visibles en el instante t. */
export function pintarFotograma(ctx, video, anotaciones, t, W, H) {
  const vw = video.videoWidth, vh = video.videoHeight;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(video, 0, 0, W, H);
  ctx.setTransform(W / vw, 0, 0, H / vh, 0, 0);
  const k = factorEscala(vw, vh);
  for (const a of anotaciones) {
    if (a.plantilla === 'calibracion') continue; // la línea de calibración es solo para medir
    if (esVisible(a, t)) dibujarAnotacion(ctx, a, k, false, { w: vw, h: vh, t });
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** Parte un texto en líneas que quepan en un ancho dado. */
function partirTexto(ctx, texto, ancho) {
  const lineas = [];
  for (const parrafo of String(texto).split('\n')) {
    let linea = '';
    for (const palabra of parrafo.split(/\s+/)) {
      const prueba = linea ? `${linea} ${palabra}` : palabra;
      if (ctx.measureText(prueba).width > ancho && linea) { lineas.push(linea); linea = palabra; } else linea = prueba;
    }
    lineas.push(linea);
  }
  return lineas;
}

/** Recuadro inferior con el texto de las notas (se muestra durante las pausas). */
export function pintarRotulo(ctx, notas, W, H) {
  if (!notas.length) return;
  const tam = Math.max(16, Math.round(Math.min(W, H) * 0.038));
  const margen = Math.round(tam * 0.8);
  const ancho = W - margen * 2;
  const bloques = notas.map((n) => {
    ctx.font = `600 ${tam}px system-ui, sans-serif`;
    const titulo = [NOMBRE_PRIORIDAD[n.prioridad] || 'Nota', ...(n.etiquetas || [])].join(' · ');
    const lt = partirTexto(ctx, titulo, ancho - tam);
    ctx.font = `${tam}px system-ui, sans-serif`;
    const texto = n.texto || (n.audioId ? '(nota de voz)' : '');
    const lx = texto ? partirTexto(ctx, texto, ancho - tam) : [];
    return { n, lt, lx };
  });
  const alto = bloques.reduce((s, b) => s + (b.lt.length + b.lx.length) * tam * 1.3 + tam * 0.5, 0) + tam * 0.5;
  let y = H - margen - alto;
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  ctx.beginPath();
  ctx.roundRect(margen, y, ancho, alto, tam * 0.4);
  ctx.fill();
  y += tam * 0.5;
  for (const b of bloques) {
    const altoB = (b.lt.length + b.lx.length) * tam * 1.3;
    ctx.fillStyle = COLOR_PRIORIDAD[b.n.prioridad] || '#fff';
    ctx.fillRect(margen + tam * 0.4, y, tam * 0.25, altoB);
    ctx.textBaseline = 'top';
    let yy = y;
    ctx.fillStyle = '#fff';
    ctx.font = `600 ${tam}px system-ui, sans-serif`;
    for (const l of b.lt) { ctx.fillText(l, margen + tam, yy); yy += tam * 1.3; }
    ctx.font = `${tam}px system-ui, sans-serif`;
    for (const l of b.lx) { ctx.fillText(l, margen + tam, yy); yy += tam * 1.3; }
    y += altoB + tam * 0.5;
  }
}

/** Indicador pequeño de pausa con el tiempo, arriba a la izquierda. */
function pintarMarcaPausa(ctx, t, W, H) {
  const tam = Math.max(14, Math.round(Math.min(W, H) * 0.03));
  const texto = `❚❚ ${formatTime(t)}`;
  ctx.font = `600 ${tam}px system-ui, sans-serif`;
  const w = ctx.measureText(texto).width + tam;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath();
  ctx.roundRect(tam * 0.6, tam * 0.6, w, tam * 1.6, tam * 0.3);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.fillText(texto, tam * 1.1, tam * 1.4);
}

/**
 * Momentos en los que el vídeo exportado se para: cada nota y cada dibujo que aparece.
 * Los momentos muy próximos (menos de 1/10 s) se juntan en una sola pausa.
 */
export function puntosDePausa(doc, ini, fin) {
  const marcas = [
    ...doc.notas.map((n) => ({ t: n.tiempo, nota: n })),
    // La trayectoria de la barra y la calibración no provocan pausas.
    ...doc.anotaciones.filter((a) => a.tipo !== 'trayectoria' && a.tipo !== 'esqueleto' && a.plantilla !== 'calibracion').map((a) => ({ t: a.inicio, nota: null })),
  ].filter((m) => m.t >= ini - 0.02 && m.t <= fin + 0.02).sort((a, b) => a.t - b.t);
  const pausas = [];
  for (const m of marcas) {
    const ultima = pausas[pausas.length - 1];
    if (ultima && m.t - ultima.t < 0.1) { if (m.nota) ultima.notas.push(m.nota); }
    else pausas.push({ t: Math.max(ini, Math.min(fin, m.t)), notas: m.nota ? [m.nota] : [] });
  }
  return pausas;
}

// ---------------------------------------------------------------------------
// Elección del códec
// ---------------------------------------------------------------------------

export async function elegirCodecVideo(W, H) {
  const bitrate = Math.min(12e6, Math.max(2e6, Math.round(W * H * FPS_SALIDA * 0.1)));
  const candidatos = [
    { codec: 'avc1.640033', mux: 'avc', extra: { avc: { format: 'avc' } } }, // H.264: se abre en todas partes
    { codec: 'avc1.4d0033', mux: 'avc', extra: { avc: { format: 'avc' } } },
    { codec: 'avc1.42003e', mux: 'avc', extra: { avc: { format: 'avc' } } },
    { codec: 'vp09.00.40.08', mux: 'vp9', extra: {} }, // alternativa si no hay H.264
  ];
  for (const c of candidatos) {
    const config = { codec: c.codec, width: W, height: H, bitrate, framerate: FPS_SALIDA, ...c.extra };
    try {
      const { supported } = await VideoEncoder.isConfigSupported(config);
      if (supported) return { config, mux: c.mux };
    } catch { /* probar el siguiente */ }
  }
  throw new Error('Este navegador no puede crear vídeos. Usa Chrome o Edge actualizados.');
}

async function elegirCodecAudio() {
  if (!('AudioEncoder' in window)) return null;
  for (const [codec, mux] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
    const config = { codec, sampleRate: MUESTREO_AUDIO, numberOfChannels: 1, bitrate: 96000 };
    try {
      if ((await AudioEncoder.isConfigSupported(config)).supported) return { config, mux };
    } catch { /* siguiente */ }
  }
  return null;
}

/** Lee y descodifica las notas de voz (a 48 kHz, mono). Devuelve { audioId: Float32Array }. */
async function cargarAudiosNotas(notas) {
  const res = {};
  const conAudio = notas.filter((n) => n.audioId);
  if (!conAudio.length) return res;
  const ctx = new OfflineAudioContext(1, 1, MUESTREO_AUDIO);
  for (const n of conAudio) {
    try {
      const blob = await leerAudio(n.audioId);
      if (!blob) continue;
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      res[n.audioId] = buf.getChannelData(0).slice();
    } catch { /* audio ilegible: se omite */ }
  }
  return res;
}

// ---------------------------------------------------------------------------
// Exportar el vídeo anotado
// ---------------------------------------------------------------------------

/**
 * Crea el MP4 anotado.
 * opciones: { url, doc, fps, ini, fin, velocidad, pausa (s), conTextos, alProgresar(fraccion), cancelado() }
 * Devuelve { blob, extension, avisos }.
 */
export async function exportarVideo({ url, doc, fps, ini, fin, velocidad = 1, pausa = 3, conTextos = true, alProgresar, cancelado }) {
  const avisos = [];
  const video = await videoAuxiliar(url);
  const vw = video.videoWidth, vh = video.videoHeight;
  const duracion = video.duration;
  fin = Math.min(fin ?? duracion, duracion);
  ini = Math.max(0, ini ?? 0);

  // Resolución de salida: como mucho 1920 px en el lado largo, siempre par.
  const s = Math.min(1, 1920 / Math.max(vw, vh));
  const W = Math.round((vw * s) / 2) * 2, H = Math.round((vh * s) / 2) * 2;

  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { alpha: false });

  // --- Guion del vídeo: tramos de reproducción y pausas ---
  const pausas = puntosDePausa(doc, ini, fin);
  const audios = await cargarAudiosNotas(pausas.flatMap((p) => p.notas));
  const guion = [];
  let cursor = ini;
  for (const p of pausas) {
    if (p.t > cursor) guion.push({ tipo: 'tramo', desde: cursor, hasta: p.t });
    const durAudio = p.notas.reduce((s2, n) => s2 + (audios[n.audioId]?.length || 0) / MUESTREO_AUDIO, 0);
    guion.push({ tipo: 'pausa', t: p.t, notas: p.notas, dur: Math.max(pausa, durAudio ? durAudio + 0.8 : 0) });
    cursor = p.t;
  }
  if (fin > cursor) guion.push({ tipo: 'tramo', desde: cursor, hasta: fin });
  for (const g of guion) g.frames = Math.max(1, Math.round((g.tipo === 'pausa' ? g.dur : (g.hasta - g.desde) / velocidad) * FPS_SALIDA));
  const totalFrames = guion.reduce((s2, g) => s2 + g.frames, 0);

  // --- Codificadores y "empaquetador" MP4 ---
  const { config: cfgVideo, mux: muxVideo } = await elegirCodecVideo(W, H);
  if (muxVideo !== 'avc') avisos.push('Este navegador no tiene H.264: el vídeo se ha creado en VP9 y puede no abrirse en el iPhone.');
  const hayAudio = Object.keys(audios).length > 0;
  const codecAudio = hayAudio ? await elegirCodecAudio() : null;
  if (hayAudio && !codecAudio) avisos.push('Este navegador no puede codificar audio: las notas de voz no se incluyen en el vídeo.');

  const destino = new ArrayBufferTarget();
  const muxer = new Muxer({
    target: destino,
    video: { codec: muxVideo, width: W, height: H, frameRate: FPS_SALIDA },
    ...(codecAudio ? { audio: { codec: codecAudio.mux, numberOfChannels: 1, sampleRate: MUESTREO_AUDIO } } : {}),
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });
  let errorCodificador = null;
  const codificador = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { errorCodificador = e; },
  });
  codificador.configure(cfgVideo);

  let n = 0; // fotograma de salida
  const pistaAudio = codecAudio ? new Float32Array(Math.ceil((totalFrames / FPS_SALIDA + 1) * MUESTREO_AUDIO)) : null;

  const codificar = async () => {
    if (errorCodificador) throw errorCodificador;
    if (cancelado?.()) throw new DOMException('Cancelado', 'AbortError');
    while (codificador.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 2));
    const frame = new VideoFrame(cv, { timestamp: Math.round((n * 1e6) / FPS_SALIDA), duration: Math.round(1e6 / FPS_SALIDA) });
    codificador.encode(frame, { keyFrame: n % (FPS_SALIDA * 2) === 0 });
    frame.close();
    n++;
    if (n % 10 === 0) alProgresar?.(n / totalFrames);
  };

  try {
    for (const g of guion) {
      if (g.tipo === 'tramo') {
        let ultimoT = -1;
        for (let i = 0; i < g.frames; i++) {
          const t = Math.min(g.hasta, g.desde + (i / FPS_SALIDA) * velocidad);
          const tf = centroFotograma(t, fps, duracion);
          if (tf !== ultimoT) {
            await buscar(video, tf);
            pintarFotograma(ctx, video, doc.anotaciones, t, W, H);
            ultimoT = tf;
          }
          await codificar();
        }
      } else {
        await buscar(video, centroFotograma(g.t, fps, duracion));
        pintarFotograma(ctx, video, doc.anotaciones, g.t, W, H);
        pintarMarcaPausa(ctx, g.t, W, H);
        if (conTextos) pintarRotulo(ctx, g.notas, W, H);
        // Audio de las notas de voz, una detrás de otra, al empezar la pausa.
        if (pistaAudio) {
          let pos = Math.round((n / FPS_SALIDA + 0.3) * MUESTREO_AUDIO);
          for (const nota of g.notas) {
            const a = audios[nota.audioId];
            if (!a) continue;
            pistaAudio.set(a.subarray(0, Math.max(0, pistaAudio.length - pos)), pos);
            pos += a.length + MUESTREO_AUDIO * 0.3;
          }
        }
        for (let i = 0; i < g.frames; i++) await codificar();
      }
    }
    await codificador.flush();

    // --- Audio ---
    if (codecAudio) {
      let errorAudio = null;
      const codAudio = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (e) => { errorAudio = e; },
      });
      codAudio.configure(codecAudio.config);
      const total = Math.round((n / FPS_SALIDA) * MUESTREO_AUDIO);
      const BLOQUE = 4800;
      for (let i = 0; i < total; i += BLOQUE) {
        const trozo = pistaAudio.slice(i, Math.min(total, i + BLOQUE));
        const ad = new AudioData({
          format: 'f32-planar', sampleRate: MUESTREO_AUDIO, numberOfChannels: 1,
          numberOfFrames: trozo.length, timestamp: Math.round((i * 1e6) / MUESTREO_AUDIO), data: trozo,
        });
        codAudio.encode(ad);
        ad.close();
      }
      await codAudio.flush();
      if (errorAudio) avisos.push('No se ha podido añadir el audio de las notas de voz.');
    }

    muxer.finalize();
    alProgresar?.(1);
    return { blob: new Blob([destino.buffer], { type: 'video/mp4' }), extension: 'mp4', avisos };
  } finally {
    if (codificador.state !== 'closed') codificador.close();
    video.removeAttribute('src');
    video.load();
  }
}

/** Descarga un archivo (en el móvil abre el menú de compartir/guardar). */
export function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
