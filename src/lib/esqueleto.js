// Fase 7: esqueleto automático con IA (MediaPipe Pose, de Google, pero funcionando DENTRO del navegador).
//
// - El modelo de IA y el motor (WebAssembly) se sirven desde la propia app: el vídeo no sale nunca del ordenador
//   y no se usa ningún servicio de Google. La primera vez se descargan ~25 MB de esta misma web; luego quedan en caché.
// - detectarEsqueleto() recorre el vídeo fotograma a fotograma y guarda la posición de 19 puntos del cuerpo.
// - Con esos puntos se calculan ángulos (rodilla, cadera, tobillo, codo, tronco, tibia, overstriding...)
//   en cualquier fotograma, se dibuja el esqueleto y se pueden "fijar" medidas como dibujos normales.
//
// Formato guardado (objeto "esqueleto"):
//   { version, fps, i0, paso, n, w, h, pts: Int16Array(n * PUNTOS.length * 3) }
//   La muestra j corresponde al fotograma i0 + j * paso del vídeo. Cada punto: x, y (píxeles del vídeo) y
//   visibilidad 0–100. Si en un fotograma no se ve a nadie, sus valores son -1.

import { videoAuxiliar, centroFotograma } from './exportar.js';
import { buscarExacto } from './recortar.js';
import { anguloTresPuntos, inclinacionVertical, inclinacionHorizontal, medidaOverstride } from './draw.js';

export const VERSION_ESQUELETO = 1;

// Puntos que se guardan (índices de MediaPipe Pose). "izq"/"dcha" son los del DEPORTISTA, no los de la pantalla.
export const PUNTOS = [
  ['nariz', 0],
  ['orejaIzq', 7], ['orejaDcha', 8],
  ['hombroIzq', 11], ['hombroDcha', 12],
  ['codoIzq', 13], ['codoDcha', 14],
  ['munecaIzq', 15], ['munecaDcha', 16],
  ['caderaIzq', 23], ['caderaDcha', 24],
  ['rodillaIzq', 25], ['rodillaDcha', 26],
  ['tobilloIzq', 27], ['tobilloDcha', 28],
  ['talonIzq', 29], ['talonDcha', 30],
  ['pieIzq', 31], ['pieDcha', 32],
];
const IDX = Object.fromEntries(PUNTOS.map(([n], i) => [n, i]));
const NP = PUNTOS.length;

// Segmentos que forman el dibujo del esqueleto.
const HUESOS = [
  ['hombroIzq', 'hombroDcha'], ['caderaIzq', 'caderaDcha'],
  ...['Izq', 'Dcha'].flatMap((s) => [
    [`hombro${s}`, `codo${s}`], [`codo${s}`, `muneca${s}`],
    [`hombro${s}`, `cadera${s}`], [`cadera${s}`, `rodilla${s}`], [`rodilla${s}`, `tobillo${s}`],
    [`tobillo${s}`, `talon${s}`], [`talon${s}`, `pie${s}`], [`tobillo${s}`, `pie${s}`],
  ]),
];

/** Por debajo de esta visibilidad (0–1) un punto se considera dudoso. */
export const VISIBLE_MIN = 0.5;

// ---------------------------------------------------------------------------
// Detector (se carga solo cuando se usa)
// ---------------------------------------------------------------------------

let promesaDetector = null;

async function cargarDetector() {
  const { PoseLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const base = new URL('mediapipe/', document.baseURI).href;
  const archivos = await FilesetResolver.forVisionTasks(base + 'wasm');
  let ultimoError;
  // GPU es mucho más rápido; si el ordenador no lo permite, se usa el procesador.
  for (const delegate of ['GPU', 'CPU']) {
    try {
      return await PoseLandmarker.createFromOptions(archivos, {
        baseOptions: { modelAssetPath: base + 'pose_landmarker_full.task', delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    } catch (e) {
      ultimoError = e;
    }
  }
  throw ultimoError || new Error('No se ha podido cargar el modelo de IA.');
}

function detector() {
  if (!promesaDetector) promesaDetector = cargarDetector().catch((e) => { promesaDetector = null; throw e; });
  return promesaDetector;
}

// ---------------------------------------------------------------------------
// Detección
// ---------------------------------------------------------------------------

/**
 * Detecta el esqueleto en el tramo [ini, fin] del vídeo.
 * opciones: { url, fps, ini, fin, alProgresar(fraccion, fase), cancelado() }
 * Devuelve el objeto esqueleto.
 */
export async function detectarEsqueleto({ url, fps, ini, fin, alProgresar, cancelado }) {
  alProgresar?.(0, 'cargando');
  const det = await detector();
  const video = await videoAuxiliar(url);
  try {
    const duracion = video.duration;
    const total = Math.max(1, Math.round(duracion * fps));
    const i0 = Math.max(0, Math.floor((ini ?? 0) * fps + 0.01));
    const i1 = Math.min(total, Math.max(i0 + 1, Math.ceil((fin ?? duracion) * fps - 0.01)));
    // Como mucho 60 muestras por segundo de vídeo (en cámara lenta de 120/240 fps no hace falta más).
    const paso = Math.max(1, Math.round(fps / 60));
    const n = Math.ceil((i1 - i0) / paso);
    const w = video.videoWidth, h = video.videoHeight;
    const pts = new Int16Array(n * NP * 3).fill(-1);
    // Marca de tiempo para MediaPipe: siempre creciente (aunque el detector se reutilice).
    let marca = (detectarEsqueleto.marca || 0) + 1000;

    for (let j = 0; j < n; j++) {
      if (cancelado?.()) throw new DOMException('Cancelado', 'AbortError');
      const idx = i0 + j * paso;
      await buscarExacto(video, centroFotograma(idx / fps, fps, duracion));
      marca += 1000 / Math.min(fps, 60);
      const res = det.detectForVideo(video, marca);
      const lm = res.landmarks?.[0];
      if (lm) {
        for (let p = 0; p < NP; p++) {
          const l = lm[PUNTOS[p][1]];
          const o = (j * NP + p) * 3;
          pts[o] = Math.round(l.x * w);
          pts[o + 1] = Math.round(l.y * h);
          pts[o + 2] = Math.round(Math.max(0, Math.min(1, l.visibility ?? 1)) * 100);
        }
      }
      if (j % 3 === 0) alProgresar?.(j / n, 'detectando');
    }
    detectarEsqueleto.marca = marca;
    alProgresar?.(1, 'detectando');
    return { version: VERSION_ESQUELETO, fps, i0, paso, n, w, h, pts };
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}

// ---------------------------------------------------------------------------
// Lectura de los datos
// ---------------------------------------------------------------------------

/** Índice de la muestra que corresponde al instante t (o -1 si está fuera del tramo detectado). */
export function muestraEn(esq, t) {
  if (!esq) return -1;
  const fotograma = Math.floor(t * esq.fps + 0.01);
  const j = Math.round((fotograma - esq.i0) / esq.paso);
  return j >= 0 && j < esq.n ? j : -1;
}

/** Tiempo (en el vídeo) de la muestra j. */
export const tiempoDe = (esq, j) => (esq.i0 + j * esq.paso + 0.5) / esq.fps;

/** Puntos de la muestra j: { nombre: [x, y, visibilidad 0–1] } o null si no se detectó a nadie. */
export function puntosDe(esq, j) {
  if (j < 0) return null;
  const o = j * NP * 3;
  if (esq.pts[o + 2] < 0) return null;
  const r = {};
  for (let p = 0; p < NP; p++) r[PUNTOS[p][0]] = [esq.pts[o + p * 3], esq.pts[o + p * 3 + 1], esq.pts[o + p * 3 + 2] / 100];
  return r;
}

/** Lado más visible en todo el tramo (el que está de cara a la cámara en una vista lateral). */
export function ladoMasVisible(esq) {
  let izq = 0, dcha = 0;
  for (let j = 0; j < esq.n; j++) {
    const o = j * NP * 3;
    if (esq.pts[o + 2] < 0) continue;
    for (const nombre of ['hombro', 'cadera', 'rodilla', 'tobillo']) {
      izq += esq.pts[o + IDX[nombre + 'Izq'] * 3 + 2];
      dcha += esq.pts[o + IDX[nombre + 'Dcha'] * 3 + 2];
    }
  }
  return izq >= dcha ? 'izq' : 'dcha';
}

/** Cuántas muestras tienen a la persona detectada. */
export function muestrasConPersona(esq) {
  let c = 0;
  for (let j = 0; j < esq.n; j++) if (esq.pts[j * NP * 3 + 2] >= 0) c++;
  return c;
}

// ---------------------------------------------------------------------------
// Medidas
// ---------------------------------------------------------------------------

const S = (lado) => (lado === 'izq' ? 'Izq' : 'Dcha');

/**
 * Medidas disponibles. Cada una dice qué puntos usa y cómo se convierte en un dibujo normal ("fijar").
 * vistas: en qué análisis se ofrece (fuerza, carrera lateral, carrera posterior).
 */
export const MEDIDAS = [
  {
    id: 'rodilla', nombre: 'Rodilla', vistas: ['fuerza', 'lateral'],
    ayuda: 'Ángulo cadera–rodilla–tobillo (180° = pierna estirada).',
    puntos: (l) => [`cadera${S(l)}`, `rodilla${S(l)}`, `tobillo${S(l)}`], tipo: 'angulo',
  },
  {
    id: 'cadera', nombre: 'Cadera', vistas: ['fuerza', 'lateral'],
    ayuda: 'Ángulo hombro–cadera–rodilla (180° = cadera extendida).',
    puntos: (l) => [`hombro${S(l)}`, `cadera${S(l)}`, `rodilla${S(l)}`], tipo: 'angulo',
  },
  {
    id: 'tobillo', nombre: 'Tobillo', vistas: ['fuerza', 'lateral'],
    ayuda: 'Ángulo rodilla–tobillo–punta del pie (menos grados = más flexión dorsal).',
    puntos: (l) => [`rodilla${S(l)}`, `tobillo${S(l)}`, `pie${S(l)}`], tipo: 'angulo',
  },
  {
    id: 'tronco', nombre: 'Tronco', vistas: ['fuerza', 'lateral'], plantilla: 'tronco', corto: 'Tronco',
    ayuda: 'Inclinación cadera–hombro respecto a la vertical.',
    puntos: (l) => [`cadera${S(l)}`, `hombro${S(l)}`], tipo: 'inclinacion',
  },
  {
    id: 'tibia', nombre: 'Tibia', vistas: ['fuerza', 'lateral'], plantilla: 'tibia', corto: 'Tibia',
    ayuda: 'Inclinación rodilla–tobillo respecto a la vertical.',
    puntos: (l) => [`rodilla${S(l)}`, `tobillo${S(l)}`], tipo: 'inclinacion',
  },
  {
    id: 'codo', nombre: 'Codo', vistas: ['fuerza'],
    ayuda: 'Ángulo hombro–codo–muñeca.',
    puntos: (l) => [`hombro${S(l)}`, `codo${S(l)}`, `muneca${S(l)}`], tipo: 'angulo',
  },
  {
    id: 'hombro', nombre: 'Hombro (brazo–tronco)', vistas: ['fuerza'],
    ayuda: 'Ángulo codo–hombro–cadera: lo abierto que está el brazo respecto al tronco (0° = brazo pegado). '
      + 'Solo es fiable si la cámara mira de frente al plano del movimiento.',
    puntos: (l) => [`codo${S(l)}`, `hombro${S(l)}`, `cadera${S(l)}`], tipo: 'angulo',
  },
  {
    id: 'overstride', nombre: 'Overstriding', vistas: ['lateral'], plantilla: 'overstride', corto: 'Overstride',
    ayuda: 'Distancia horizontal cadera–talón, en % de la pierna. Solo tiene sentido en el contacto inicial.',
    puntos: (l) => [`cadera${S(l)}`, `talon${S(l)}`], tipo: 'overstride',
  },
  {
    id: 'pelvis', nombre: 'Caída de pelvis', vistas: ['posterior'], plantilla: 'pelvis', corto: 'Pelvis', referencia: 'horizontal',
    ayuda: 'Inclinación de la línea entre caderas respecto a la horizontal.',
    puntos: () => ['caderaIzq', 'caderaDcha'], tipo: 'inclinacion', sinLado: true,
  },
  {
    id: 'valgo', nombre: 'Rodilla (vista posterior)', vistas: ['posterior'], plantilla: 'valgo', corto: 'Rodilla',
    ayuda: 'Ángulo cadera–rodilla–tobillo visto desde atrás (180° = alineado).',
    puntos: (l) => [`cadera${S(l)}`, `rodilla${S(l)}`, `tobillo${S(l)}`], tipo: 'angulo',
  },
  {
    // Solo para «Medir en todos los contactos» (carrera lateral): misma medida que la plantilla manual.
    id: 'rodillaContacto', nombre: 'Rodilla en el contacto', vistas: [], plantilla: 'rodillaContacto', corto: 'Rodilla contacto',
    ayuda: 'Ángulo cadera–rodilla–tobillo en el contacto inicial.',
    puntos: (l) => [`cadera${S(l)}`, `rodilla${S(l)}`, `tobillo${S(l)}`], tipo: 'angulo',
  },
];

export const medidaPorId = (id) => MEDIDAS.find((m) => m.id === id);

/** Medidas que se ofrecen para un tipo de análisis ('fuerza') o vista de carrera ('lateral' | 'posterior'). */
export const medidasPara = (vista) => MEDIDAS.filter((m) => m.vistas.includes(vista));

/** Valor de una medida con unos puntos dados: { valor, texto, dudoso } o null. */
export function valorMedida(m, pts, lado) {
  if (!pts) return null;
  const nombres = m.puntos(lado);
  const q = nombres.map((n) => pts[n]);
  const dudoso = q.some((p) => p[2] < VISIBLE_MIN);
  let valor;
  if (m.tipo === 'angulo') valor = anguloTresPuntos(q[0], q[1], q[2]);
  else if (m.tipo === 'inclinacion') valor = m.referencia === 'horizontal' ? inclinacionHorizontal(q[0], q[1]) : inclinacionVertical(q[0], q[1]);
  else if (m.tipo === 'overstride') valor = medidaOverstride({ puntos: [q[0], q[1]] })?.pct ?? null;
  if (valor == null) return null;
  const texto = m.tipo === 'overstride' ? `${Math.round(valor)} %` : `${Math.round(valor)}°`;
  return { valor, texto, dudoso };
}

/** Serie temporal de una medida: [{ t, v }] (v = null si no se ve bien). */
export function serieMedida(esq, m, lado) {
  const serie = [];
  for (let j = 0; j < esq.n; j++) {
    const r = valorMedida(m, puntosDe(esq, j), lado);
    serie.push({ t: tiempoDe(esq, j), v: r && !r.dudoso ? r.valor : null });
  }
  return serie;
}

/**
 * Pierna que está apoyada: la del talón más bajo en la imagen.
 * De perfil, la IA a veces intercambia izquierda y derecha; en un contacto, el pie apoyado es el más bajo,
 * así que esto es más fiable que la etiqueta de la IA.
 */
export function ladoApoyado(pts) {
  return pts.talonIzq[1] >= pts.talonDcha[1] ? 'izq' : 'dcha';
}

/**
 * Convierte una medida en el instante t en un dibujo normal (editable, sale en el PDF y en el vídeo).
 * lado: pierna del esqueleto que se usa; ladoEtiqueta: el que se anota (por defecto, el mismo).
 */
export function anotacionDeMedida(m, pts, lado, { id, inicio, fin, color, grosor, esCarrera, ladoEtiqueta = lado }) {
  const q = m.puntos(lado).map((n) => [pts[n][0], pts[n][1]]);
  const conPlantilla = esCarrera && m.plantilla;
  return {
    id, tipo: m.tipo, puntos: q, color, grosor, inicio, fin,
    ...(conPlantilla
      ? { plantilla: m.plantilla, etiqueta: m.corto, ...(m.sinLado ? {} : { lado: ladoEtiqueta }) }
      : { etiqueta: m.nombre, ...(m.sinLado ? {} : { lado: ladoEtiqueta }) }),
    ...(m.referencia ? { referencia: m.referencia } : {}),
    origen: 'esqueleto',
  };
}

// ---------------------------------------------------------------------------
// Dibujo
// ---------------------------------------------------------------------------

/**
 * Dibuja el esqueleto del instante t. Se llama con el lienzo ya en coordenadas de píxeles del vídeo.
 * lado: el lado que se resalta (el otro se dibuja más tenue).
 */
export function dibujarEsqueleto(ctx, esq, t, k, lado) {
  const pts = puntosDe(esq, muestraEn(esq, t));
  if (!pts) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 3 * k;
  const color = (nombre) => {
    const esLado = lado && nombre.endsWith(S(lado));
    const esOtro = lado && nombre.endsWith(S(lado === 'izq' ? 'dcha' : 'izq'));
    return esLado ? '#00e5ff' : esOtro ? 'rgba(255,255,255,0.55)' : '#ffffff';
  };
  for (const [a, b] of HUESOS) {
    const p = pts[a], q = pts[b];
    const dudoso = p[2] < VISIBLE_MIN || q[2] < VISIBLE_MIN;
    const colorA = color(a), colorB = color(b);
    ctx.strokeStyle = colorA === colorB ? colorA : 'rgba(255,255,255,0.8)';
    ctx.lineWidth = (colorA === '#00e5ff' && colorB === '#00e5ff' ? 3.2 : 2.2) * k;
    ctx.globalAlpha = dudoso ? 0.35 : 1;
    ctx.setLineDash(dudoso ? [5 * k, 5 * k] : []);
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(q[0], q[1]);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const [nombre] of PUNTOS) {
    if (nombre === 'nariz' || nombre.startsWith('oreja')) continue;
    const p = pts[nombre];
    ctx.globalAlpha = p[2] < VISIBLE_MIN ? 0.35 : 1;
    ctx.fillStyle = color(nombre);
    ctx.beginPath();
    ctx.arc(p[0], p[1], 3.6 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * "Dibujo" provisional que representa el esqueleto en la lista de anotaciones que se pintan
 * (reproductor, revisión, vídeo exportado y PDF). No se guarda en el análisis.
 */
export const anotacionEsqueleto = (esq, lado) => ({
  id: '__esqueleto', tipo: 'esqueleto', puntos: [[0, 0]], inicio: -1, fin: null, color: '#fff', grosor: 3,
  dibujar: (ctx, t, k) => dibujarEsqueleto(ctx, esq, t, k, lado),
});

// ---------------------------------------------------------------------------
// Guardar / leer y recortar
// ---------------------------------------------------------------------------

/** A JSON (para la carpeta): los puntos van en base64 para que ocupe poco. */
export function esqueletoAJSON(esq) {
  const bytes = new Uint8Array(esq.pts.buffer, esq.pts.byteOffset, esq.pts.byteLength);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  const { pts, ...resto } = esq;
  return JSON.stringify({ ...resto, pts: btoa(bin) });
}

export function esqueletoDeJSON(texto) {
  try {
    const d = typeof texto === 'string' ? JSON.parse(texto) : texto;
    if (!d || d.version !== VERSION_ESQUELETO) return null;
    const bin = atob(d.pts);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { ...d, pts: new Int16Array(bytes.buffer) };
  } catch {
    return null;
  }
}

/** Adapta el esqueleto a un vídeo recortado que empieza en el fotograma I0 y tiene nF fotogramas. */
export function recortarEsqueleto(esq, desde, hasta) {
  const I0 = Math.round(desde * esq.fps), I1 = Math.round(hasta * esq.fps);
  const muestras = [];
  for (let j = 0; j < esq.n; j++) {
    const f = esq.i0 + j * esq.paso;
    if (f >= I0 && f < I1) muestras.push(j);
  }
  if (!muestras.length) return null;
  const pts = new Int16Array(muestras.length * NP * 3);
  muestras.forEach((j, k) => pts.set(esq.pts.subarray(j * NP * 3, (j + 1) * NP * 3), k * NP * 3));
  return { ...esq, i0: esq.i0 + muestras[0] * esq.paso - I0, n: muestras.length, pts };
}

