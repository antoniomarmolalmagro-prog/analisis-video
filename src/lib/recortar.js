// Recortar el vídeo en el tiempo: crea un vídeo nuevo, LIMPIO (sin dibujos), solo con el tramo elegido,
// y mueve los dibujos, notas, eventos de carrera y trayectoria de la barra para que sigan en su sitio.
//
// Se copia cada fotograma del original una sola vez y a los mismos fotogramas por segundo,
// así la cámara lenta se conserva. El sonido original también se conserva si el navegador sabe leerlo.

import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { videoAuxiliar, buscar, centroFotograma } from './exportar.js';

const MUESTREO_AUDIO = 48000;

/** Primer fotograma y número de fotogramas del tramo [ini, fin]. */
export function fotogramasDelTramo(ini, fin, fps, duracion) {
  const total = Math.max(1, Math.round(duracion * fps));
  const i0 = Math.min(total - 1, Math.max(0, Math.floor((ini ?? 0) * fps + 0.01)));
  const i1 = Math.min(total, Math.max(i0 + 1, Math.ceil((fin ?? duracion) * fps - 0.01)));
  return { i0, n: i1 - i0, desde: i0 / fps, hasta: i1 / fps };
}

/**
 * Como buscar(), pero además espera a que el navegador tenga de verdad el fotograma nuevo
 * (a veces avisa de que ha llegado un instante antes y se copiaría el fotograma anterior).
 */
export async function buscarExacto(video, t) {
  if (!('requestVideoFrameCallback' in video)) return buscar(video, t);
  let id;
  const presentado = new Promise((ok) => { id = video.requestVideoFrameCallback((_, meta) => ok(meta)); });
  await buscar(video, t);
  const meta = await Promise.race([presentado, new Promise((ok) => setTimeout(() => ok(null), 250))]);
  if (!meta) video.cancelVideoFrameCallback(id);
  return meta;
}

async function elegirCodec(W, H, fps) {
  // Calidad alta: es el vídeo con el que se va a seguir trabajando.
  const bitrate = Math.round(Math.min(25e6, Math.max(4e6, W * H * Math.min(fps, 60) * 0.15)));
  const candidatos = [
    { codec: 'avc1.640033', mux: 'avc', extra: { avc: { format: 'avc' } } }, // H.264 (se abre en todas partes)
    { codec: 'avc1.640034', mux: 'avc', extra: { avc: { format: 'avc' } } }, // H.264 nivel 5.2 (fps muy altos)
    { codec: 'avc1.4d0033', mux: 'avc', extra: { avc: { format: 'avc' } } },
    { codec: 'avc1.42003e', mux: 'avc', extra: { avc: { format: 'avc' } } },
    { codec: 'vp09.00.40.08', mux: 'vp9', extra: {} },
  ];
  for (const c of candidatos) {
    const config = { codec: c.codec, width: W, height: H, bitrate, framerate: fps, ...c.extra };
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported) return { config, mux: c.mux };
    } catch { /* probar el siguiente */ }
  }
  throw new Error('Este navegador no puede crear vídeos. Usa Chrome o Edge actualizados.');
}

/** Lee el sonido del vídeo original (mono, 48 kHz). Devuelve null si no tiene o no se puede leer. */
// Por encima de este tamaño no se lee el sonido: el vídeo entero tendría que caber en la memoria
// (en el iPhone podría cerrarse la página). El vídeo nuevo saldría sin sonido.
const MAX_BYTES_SONIDO = 250 * 1024 * 1024;

async function leerSonido(url) {
  try {
    const archivo = await (await fetch(url)).blob();
    if (archivo.size > MAX_BYTES_SONIDO) return 'grande';
    const datos = await archivo.arrayBuffer();
    const ctx = new OfflineAudioContext(1, 1, MUESTREO_AUDIO);
    const buf = await ctx.decodeAudioData(datos);
    const mono = new Float32Array(buf.length);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const canal = buf.getChannelData(c);
      for (let i = 0; i < mono.length; i++) mono[i] += canal[i] / buf.numberOfChannels;
    }
    return mono;
  } catch {
    return null; // vídeo sin sonido o formato de audio que el navegador no lee
  }
}

async function elegirCodecAudio() {
  if (!('AudioEncoder' in window)) return null;
  for (const [codec, mux] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
    const config = { codec, sampleRate: MUESTREO_AUDIO, numberOfChannels: 1, bitrate: 128000 };
    try {
      if ((await AudioEncoder.isConfigSupported(config)).supported) return { config, mux };
    } catch { /* siguiente */ }
  }
  return null;
}

/**
 * Crea el vídeo recortado.
 * opciones: { url, fps, ini, fin, alProgresar(fraccion), cancelado() }
 * Devuelve { blob, desde, hasta, avisos }: desde/hasta = tramo exacto del original que se ha copiado.
 */
export async function recortarVideo({ url, fps, ini, fin, alProgresar, cancelado }) {
  const avisos = [];
  const video = await videoAuxiliar(url);
  const duracion = video.duration;
  const { i0, n, desde, hasta } = fotogramasDelTramo(ini, fin, fps, duracion);
  const vw = video.videoWidth, vh = video.videoHeight;
  // Como mucho 1920 px en el lado largo (más no aporta nada al análisis), siempre par.
  const s = Math.min(1, 1920 / Math.max(vw, vh));
  const W = Math.round((vw * s) / 2) * 2, H = Math.round((vh * s) / 2) * 2;

  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { alpha: false });

  const { config: cfgVideo, mux: muxVideo } = await elegirCodec(W, H, fps);
  if (muxVideo !== 'avc') avisos.push('Este navegador no tiene H.264: el vídeo se ha creado en VP9 y puede no abrirse en el iPhone.');

  // Sonido original del tramo.
  let sonido = await leerSonido(url);
  if (sonido === 'grande') {
    avisos.push('El vídeo es muy grande para copiar su sonido: el vídeo nuevo no tiene sonido.');
    sonido = null;
  }
  const codecAudio = sonido ? await elegirCodecAudio() : null;
  if (sonido && !codecAudio) avisos.push('Este navegador no puede codificar audio: el vídeo nuevo no tiene sonido.');

  const destino = new ArrayBufferTarget();
  const muxer = new Muxer({
    target: destino,
    video: { codec: muxVideo, width: W, height: H, frameRate: fps },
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
  // Fotogramas clave frecuentes: así ir adelante y atrás fotograma a fotograma va fluido.
  const cadaClave = Math.max(1, Math.round(fps / 2));
  let repetidos = 0, ultimoMedia = -1; // fotogramas que el navegador entregó mal a la primera (se vuelven a pedir)

  try {
    for (let k = 0; k < n; k++) {
      if (errorCodificador) throw errorCodificador;
      if (cancelado?.()) throw new DOMException('Cancelado', 'AbortError');
      // Si el navegador entrega otra vez el fotograma anterior (pasa de vez en cuando),
      // se vuelve a pedir, hasta 3 veces.
      const tf = centroFotograma((i0 + k) / fps, fps, duracion);
      for (let intento = 0; intento < 3; intento++) {
        const meta = await buscarExacto(video, tf);
        const repetido = meta && k > 0 && meta.mediaTime <= ultimoMedia + 1e-6 && tf > ultimoMedia + 0.5 / fps;
        if (!repetido) { if (meta) ultimoMedia = meta.mediaTime; break; }
        repetidos++;
        await buscar(video, Math.max(0, tf - 2 / fps)); // salto a otro sitio para obligar a descodificar de nuevo
      }
      ctx.drawImage(video, 0, 0, W, H);
      while (codificador.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 2));
      const frame = new VideoFrame(cv, { timestamp: Math.round((k * 1e6) / fps), duration: Math.round(1e6 / fps) });
      codificador.encode(frame, { keyFrame: k % cadaClave === 0 });
      frame.close();
      if (k % 5 === 0) alProgresar?.(k / n);
    }
    await codificador.flush();

    if (codecAudio) {
      let errorAudio = null;
      const codAudio = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (e) => { errorAudio = e; },
      });
      codAudio.configure(codecAudio.config);
      const a0 = Math.round(desde * MUESTREO_AUDIO);
      const total = Math.round((n / fps) * MUESTREO_AUDIO);
      const pista = new Float32Array(total);
      pista.set(sonido.subarray(a0, Math.min(sonido.length, a0 + total)));
      const BLOQUE = 4800;
      for (let i = 0; i < total; i += BLOQUE) {
        const trozo = pista.slice(i, Math.min(total, i + BLOQUE));
        const ad = new AudioData({
          format: 'f32-planar', sampleRate: MUESTREO_AUDIO, numberOfChannels: 1,
          numberOfFrames: trozo.length, timestamp: Math.round((i * 1e6) / MUESTREO_AUDIO), data: trozo,
        });
        codAudio.encode(ad);
        ad.close();
      }
      await codAudio.flush();
      if (errorAudio) avisos.push('No se ha podido copiar el sonido original.');
    }

    muxer.finalize();
    alProgresar?.(1);
    return { blob: new Blob([destino.buffer], { type: 'video/mp4' }), desde, hasta, avisos };
  } finally {
    if (codificador.state !== 'closed') codificador.close();
    video.removeAttribute('src');
    video.load();
  }
}

/**
 * Convertir a formato compatible: el vídeo entero, copiado a MP4 H.264 (el formato que se abre en todas partes),
 * con los mismos fotogramas por segundo (la cámara lenta se conserva) y el sonido.
 * Útil para vídeos HEVC del iPhone: el iPhone sí sabe leerlos, así que la conversión se hace allí.
 */
export const convertirVideo = (opciones) => recortarVideo({ ...opciones, ini: 0, fin: null });

/**
 * Adapta el análisis al vídeo recortado: todo se adelanta "desde" segundos y
 * se quita lo que queda fuera del tramo [desde, hasta].
 * Devuelve { doc, quitados: { notas, dibujos, eventos } }.
 */
export function recortarDoc(doc, desde, hasta) {
  const M = 0.02; // tolerancia de medio fotograma
  const dentro = (t) => t >= desde - M && t <= hasta + M;
  const mover = (t) => Math.max(0, Math.min(hasta - desde, t - desde));
  const quitados = { notas: 0, dibujos: 0, eventos: 0 };

  // Claves de las repeticiones de la barra (se basan en el tiempo de inicio de cada repetición).
  const nuevaClave = {};
  const anotaciones = [];
  for (const a of doc.anotaciones) {
    if (a.tipo === 'trayectoria') {
      const idx = a.tiempos.map((t, i) => i).filter((i) => dentro(a.tiempos[i]));
      for (const i of idx) nuevaClave[a.tiempos[i].toFixed(2)] = (a.tiempos[i] - desde).toFixed(2);
      if (idx.length < 3) { quitados.dibujos++; continue; }
      anotaciones.push({ ...a, tiempos: idx.map((i) => mover(a.tiempos[i])), puntos: idx.map((i) => a.puntos[i]) });
      continue;
    }
    // La medida del disco sirve para todo el vídeo: se conserva siempre.
    const fuera = a.inicio > hasta + M || (a.fin != null && a.fin < desde - M);
    if (fuera && a.plantilla !== 'calibracion') { quitados.dibujos++; continue; }
    anotaciones.push({ ...a, inicio: mover(a.inicio), fin: a.fin == null ? null : mover(a.fin) });
  }

  const notas = [];
  for (const nota of doc.notas) {
    if (dentro(nota.tiempo)) notas.push({ ...nota, tiempo: mover(nota.tiempo) });
    else quitados.notas++;
  }

  let carrera = doc.carrera;
  if (carrera?.eventos?.length) {
    const eventos = carrera.eventos.filter((e) => dentro(e.t)).map((e) => ({ ...e, t: mover(e.t) }));
    quitados.eventos = carrera.eventos.length - eventos.length;
    carrera = { ...carrera, eventos };
  }

  let barra = doc.barra;
  if (barra) {
    const cambiar = (lista) => (lista || []).filter((c) => nuevaClave[c]).map((c) => nuevaClave[c]);
    barra = { ...barra, excluidas: cambiar(barra.excluidas), incluidasAMano: cambiar(barra.incluidasAMano) };
  }

  return { doc: { ...doc, anotaciones, notas, carrera, barra }, quitados };
}
