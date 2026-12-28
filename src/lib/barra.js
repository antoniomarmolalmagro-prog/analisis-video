// Fase 5: seguimiento de la barra, repeticiones y pérdida de velocidad.
//
// Cómo funciona el seguimiento (sin IA, en el navegador):
//   1. Tocas el centro del extremo de la barra (el centro del disco) en un fotograma.
//   2. La app guarda un "recorte" de esa zona (la plantilla) y, fotograma a fotograma,
//      busca alrededor de la posición anterior el sitio que más se le parece
//      (correlación cruzada normalizada). Así obtiene la posición de la barra en cada instante.
//   3. Con esas posiciones calcula las subidas (fases concéntricas), su velocidad media
//      y la pérdida de velocidad entre la repetición más rápida y la última.
//
// La trayectoria se guarda como un dibujo más (tipo 'trayectoria') con sus tiempos,
// para que se vea en el vídeo, en el vídeo exportado y en el PDF.

import { videoAuxiliar, buscar } from './exportar.js';

export const BARRA_VACIA = { factorLento: 1, refCm: 45, direccion: 'arriba', excluidas: [], incluidasAMano: [], rirDeclarado: null };

/**
 * Hacia dónde va la fase de esfuerzo (concéntrica) en la imagen.
 * fase: cómo se llama esa fase en los textos; excentrica / concentrica: rótulos cortos del vídeo de conclusión.
 */
export const DIRECCIONES = [
  { valor: 'arriba', nombre: 'Hacia arriba', ejemplos: 'sentadilla, press, peso muerto, remo con barra o mancuerna, dominadas', fase: 'subida', excentrica: 'baja', concentrica: 'sube ▲' },
  { valor: 'abajo', nombre: 'Hacia abajo', ejemplos: 'jalón al pecho, tríceps en polea', fase: 'bajada', excentrica: 'sube', concentrica: 'baja ▼' },
  { valor: 'derecha', nombre: 'Horizontal, hacia la derecha del vídeo', ejemplos: 'remo en polea, press horizontal…', fase: 'fase de esfuerzo', excentrica: 'vuelve', concentrica: 'esfuerzo ▶' },
  { valor: 'izquierda', nombre: 'Horizontal, hacia la izquierda del vídeo', ejemplos: 'remo en polea, press horizontal…', fase: 'fase de esfuerzo', excentrica: 'vuelve', concentrica: '◀ esfuerzo' },
];
export const direccionDe = (barra) => DIRECCIONES.find((d) => d.valor === barra?.direccion) || DIRECCIONES[0];

const LADO_TRABAJO = 540; // los fotogramas se analizan reducidos a este tamaño (más rápido)
const UMBRAL_PERDIDA = 0.5; // parecido mínimo (de -1 a 1) para dar por buena la posición

// ---------------------------------------------------------------------------
// Utilidades de imagen
// ---------------------------------------------------------------------------

function aGris(ctx, W, H) {
  const d = ctx.getImageData(0, 0, W, H).data;
  const g = new Float32Array(W * H);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  return g;
}

/** Recorte cuadrado (2r+1)² centrado en (cx, cy). */
function recortar(g, W, H, cx, cy, r) {
  const n = 2 * r + 1;
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const yy = Math.min(H - 1, Math.max(0, cy - r + y));
    for (let x = 0; x < n; x++) {
      const xx = Math.min(W - 1, Math.max(0, cx - r + x));
      out[y * n + x] = g[yy * W + xx];
    }
  }
  return out;
}

/** Plantilla con media cero y su norma (para la correlación normalizada). */
function prepararPlantilla(crudo) {
  let media = 0;
  for (const v of crudo) media += v;
  media /= crudo.length;
  const z = new Float32Array(crudo.length);
  let norma = 0;
  for (let i = 0; i < crudo.length; i++) { z[i] = crudo[i] - media; norma += z[i] * z[i]; }
  return { crudo, z, norma: Math.sqrt(norma) };
}

/** Parecido (-1 a 1) entre la plantilla y la imagen centrada en (cx, cy). */
function parecido(g, W, tpl, r, cx, cy) {
  const n = 2 * r + 1;
  let s = 0, s2 = 0, cruz = 0, k = 0;
  for (let y = 0; y < n; y++) {
    let idx = (cy - r + y) * W + (cx - r);
    for (let x = 0; x < n; x++, idx++, k++) {
      const v = g[idx];
      s += v;
      s2 += v * v;
      cruz += tpl.z[k] * v;
    }
  }
  const N = n * n;
  const varianza = s2 - (s * s) / N;
  if (varianza <= 1e-6 || tpl.norma <= 1e-6) return -1;
  return cruz / (tpl.norma * Math.sqrt(varianza));
}

/** Busca la plantilla alrededor de (px, py) con radio R. Devuelve { x, y, score } con precisión subpíxel. */
function localizar(g, W, H, tpl, r, px, py, R) {
  const xmin = Math.max(r, Math.round(px - R)), xmax = Math.min(W - 1 - r, Math.round(px + R));
  const ymin = Math.max(r, Math.round(py - R)), ymax = Math.min(H - 1 - r, Math.round(py + R));
  let mejor = -2, bx = Math.round(px), by = Math.round(py);
  // Búsqueda gruesa (de 2 en 2) y luego fina alrededor del mejor.
  for (let y = ymin; y <= ymax; y += 2) {
    for (let x = xmin; x <= xmax; x += 2) {
      const s = parecido(g, W, tpl, r, x, y);
      if (s > mejor) { mejor = s; bx = x; by = y; }
    }
  }
  const cx = bx, cy = by;
  for (let y = Math.max(ymin, cy - 2); y <= Math.min(ymax, cy + 2); y++) {
    for (let x = Math.max(xmin, cx - 2); x <= Math.min(xmax, cx + 2); x++) {
      const s = parecido(g, W, tpl, r, x, y);
      if (s > mejor) { mejor = s; bx = x; by = y; }
    }
  }
  // Ajuste subpíxel con una parábola en cada eje.
  const sub = (a, b, c) => { const den = a - 2 * b + c; return den < 0 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * den))) : 0; };
  let dx = 0, dy = 0;
  if (bx > xmin && bx < xmax) dx = sub(parecido(g, W, tpl, r, bx - 1, by), mejor, parecido(g, W, tpl, r, bx + 1, by));
  if (by > ymin && by < ymax) dy = sub(parecido(g, W, tpl, r, bx, by - 1), mejor, parecido(g, W, tpl, r, bx, by + 1));
  return { x: bx + dx, y: by + dy, score: mejor };
}

// ---------------------------------------------------------------------------
// Seguimiento
// ---------------------------------------------------------------------------

/**
 * Sigue la barra desde el instante t0 (donde se ha tocado el punto [x, y], en píxeles del vídeo)
 * hasta tFin. Devuelve { tiempos, puntos, perdidoEn } (perdidoEn = instante en que se perdió, o null).
 */
export async function seguirBarra({ url, fps, t0, x, y, tFin, alProgresar, cancelado }) {
  const video = await videoAuxiliar(url);
  try {
    const vw = video.videoWidth, vh = video.videoHeight;
    const s = Math.min(1, LADO_TRABAJO / Math.max(vw, vh));
    const W = Math.round(vw * s), H = Math.round(vh * s);
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const L = Math.max(W, H);
    const r = Math.max(8, Math.round(L * 0.035)); // tamaño de la plantilla
    const radioBase = Math.max(Math.round(r * 1.2), Math.round(L * 0.06)); // zona de búsqueda

    tFin = Math.min(tFin ?? video.duration, video.duration - 0.001);
    const paso = Math.max(1, Math.round(fps / 60)); // como mucho 60 posiciones por segundo de vídeo
    const i0 = Math.floor(t0 * fps + 0.01), iFin = Math.floor(tFin * fps);
    const tiempos = [], puntos = [];
    let tpl = null, original = null, pos = null, vel = { x: 0, y: 0 }, perdidoEn = null;

    for (let i = i0; i <= iFin; i += paso) {
      if (cancelado?.()) throw new DOMException('Cancelado', 'AbortError');
      const t = (i + 0.5) / fps;
      await buscar(video, t);
      ctx.drawImage(video, 0, 0, W, H);
      const g = aGris(ctx, W, H);
      if (!tpl) {
        pos = { x: x * s, y: y * s };
        original = recortar(g, W, H, Math.round(pos.x), Math.round(pos.y), r);
        tpl = prepararPlantilla(original);
      } else {
        const pred = { x: pos.x + vel.x, y: pos.y + vel.y };
        const R = radioBase + Math.ceil(Math.hypot(vel.x, vel.y));
        let m = localizar(g, W, H, tpl, r, pred.x, pred.y, R);
        // Si la plantilla actualizada se ha "desviado", probar con la original.
        if (m.score < 0.7) {
          const tplOrig = prepararPlantilla(original);
          const m2 = localizar(g, W, H, tplOrig, r, pred.x, pred.y, R);
          if (m2.score > m.score) m = m2;
        }
        if (m.score < UMBRAL_PERDIDA) { perdidoEn = t; break; }
        vel = { x: (m.x - pos.x) * 0.7 + vel.x * 0.3, y: (m.y - pos.y) * 0.7 + vel.y * 0.3 };
        pos = { x: m.x, y: m.y };
        // La plantilla se va adaptando poco a poco (cambios de luz, giro del disco…).
        if (m.score > 0.8) {
          const nuevo = recortar(g, W, H, Math.round(pos.x), Math.round(pos.y), r);
          const mezcla = new Float32Array(nuevo.length);
          for (let k = 0; k < nuevo.length; k++) mezcla[k] = 0.85 * tpl.crudo[k] + 0.15 * nuevo[k];
          tpl = prepararPlantilla(mezcla);
        }
      }
      tiempos.push(Math.round(t * 1e4) / 1e4);
      puntos.push([Math.round((pos.x / s) * 10) / 10, Math.round((pos.y / s) * 10) / 10]);
      alProgresar?.((i - i0) / Math.max(1, iFin - i0));
    }
    alProgresar?.(1);
    return { tiempos, puntos, perdidoEn };
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}

// ---------------------------------------------------------------------------
// Análisis: repeticiones y velocidad
// ---------------------------------------------------------------------------

/** Media móvil centrada. */
function suavizar(v, ventana) {
  const m = Math.floor(ventana / 2);
  const out = new Array(v.length);
  for (let i = 0; i < v.length; i++) {
    let s = 0, n = 0;
    for (let j = Math.max(0, i - m); j <= Math.min(v.length - 1, i + m); j++) { s += v[j]; n++; }
    out[i] = s / n;
  }
  return out;
}

/**
 * Filtro de Hampel: si un punto se aleja mucho de la mediana de sus vecinos (±3 fotogramas),
 * se cambia por esa mediana. Un salto suelto se corrige; una subida o bajada real, no.
 */
function quitarSaltos(x) {
  const rango = Math.max(...x) - Math.min(...x);
  const med = (w) => { const o = [...w].sort((a, b) => a - b); return o[o.length >> 1]; };
  return x.map((v, i) => {
    const w = x.slice(Math.max(0, i - 3), Math.min(x.length, i + 4));
    const m = med(w);
    const mad = med(w.map((u) => Math.abs(u - m))) * 1.4826;
    return Math.abs(v - m) > Math.max(3 * mad, rango * 0.08) ? m : v;
  });
}

/** Longitud en píxeles de la línea de calibración (diámetro del disco), o null. */
export function calibracion(anotaciones) {
  const c = [...anotaciones].reverse().find((a) => a.plantilla === 'calibracion' && a.puntos?.length >= 2);
  if (!c) return null;
  const [p, q] = [c.puntos[0], c.puntos[c.puntos.length - 1]];
  const px = Math.hypot(q[0] - p[0], q[1] - p[1]);
  return px > 2 ? { id: c.id, px } : null;
}

export const trayectoriaDe = (anotaciones) => [...anotaciones].reverse().find((a) => a.tipo === 'trayectoria');

/**
 * Calcula las repeticiones a partir de la trayectoria.
 * Devuelve null si no hay seguimiento, o
 * { reps: [{ n, inicio, fin, recorrido (cm o px), vMedia, vPico, perdida (%), incluida }],
 *   unidad: 'm/s' | null, perdida (%), incluidas }.
 */
export function analizarBarra(doc) {
  const tr = trayectoriaDe(doc.anotaciones || []);
  if (!tr || tr.puntos.length < 10) return null;
  const barra = { ...BARRA_VACIA, ...(doc.barra || {}) };
  const f = barra.factorLento || 1;
  const t = tr.tiempos.map((x) => x / f); // tiempo real
  // Posición a lo largo de la dirección del esfuerzo: crece durante la fase concéntrica.
  // (En la imagen, la y crece hacia abajo y la x hacia la derecha.)
  const proyectar = { arriba: (p) => -p[1], abajo: (p) => p[1], derecha: (p) => p[0], izquierda: (p) => -p[0] }[barra.direccion] || ((p) => -p[1]);
  // Se quitan los saltos sueltos (uno o dos fotogramas en que el seguimiento se despista, p. ej. por el
  // desenfoque de un tirón rápido). Los movimientos de verdad no se tocan.
  const yArriba = quitarSaltos(tr.puntos.map(proyectar));
  const cal = calibracion(doc.anotaciones || []);
  const mPorPx = cal ? barra.refCm / 100 / cal.px : null;

  // Suavizado: unos 0,08 s reales.
  const dt = (t[t.length - 1] - t[0]) / (t.length - 1);
  const ventana = Math.max(3, Math.round(0.08 / dt) | 1);
  const y = suavizar(yArriba, ventana);
  const v = y.map((_, i) => {
    const a = Math.max(0, i - 1), b = Math.min(y.length - 1, i + 1);
    return (y[b] - y[a]) / (t[b] - t[a] || 1);
  });

  // Puntos más bajos y más altos, con histéresis para no confundir temblores con repeticiones.
  const rango = Math.max(...y) - Math.min(...y);
  const umbral = Math.max(rango * 0.25, 1);
  const extremos = []; // { i, tipo: 'abajo' | 'arriba' }
  let dir = 0, iMin = 0, iMax = 0;
  for (let i = 1; i < y.length; i++) {
    if (y[i] > y[iMax]) iMax = i;
    if (y[i] < y[iMin]) iMin = i;
    if (dir >= 0 && y[iMax] - y[i] > umbral) { // empieza a bajar: iMax fue un punto alto
      if (dir === 0 || extremos[extremos.length - 1]?.tipo !== 'arriba') extremos.push({ i: iMax, tipo: 'arriba' });
      dir = -1; iMin = i;
    } else if (dir <= 0 && y[i] - y[iMin] > umbral) { // empieza a subir: iMin fue un punto bajo
      if (dir === 0 || extremos[extremos.length - 1]?.tipo !== 'abajo') extremos.push({ i: iMin, tipo: 'abajo' });
      dir = 1; iMax = i;
    }
  }
  if (dir === 1) extremos.push({ i: iMax, tipo: 'arriba' }); // terminó subiendo

  // Cada subida (abajo → arriba) es una fase concéntrica.
  const fases = [];
  for (let k = 0; k + 1 < extremos.length; k++) {
    const a = extremos[k], b = extremos[k + 1];
    if (a.tipo !== 'abajo' || b.tipo !== 'arriba') continue;
    const amp = y[b.i] - y[a.i];
    let ip = a.i;
    for (let i = a.i; i <= b.i; i++) if (v[i] > v[ip]) ip = i;
    if (amp <= 0) continue;
    // Inicio y fin de la subida, con las posiciones SIN suavizar (el suavizado alargaría la subida):
    // desde el momento de máxima velocidad se retrocede/avanza mientras la barra siga subiendo
    // a más del 4 % de esa velocidad. Así no cuenta el tiempo quieto abajo o arriba.
    const umbralV = 0.04 * v[ip];
    const vTramo = (i) => (yArriba[i + 1] - yArriba[i]) / (t[i + 1] - t[i] || 1);
    // Un fotograma repetido (frecuente en vídeos de móvil) parece una parada de un instante:
    // se tolera si justo antes/después la barra sigue moviéndose.
    const sube = (i) => vTramo(i) > umbralV;
    let ini = ip, fin = ip;
    // Punto de estancamiento: en una repetición dura la barra puede casi pararse un momento
    // a mitad de recorrido y luego seguir subiendo. Si falta todavía un buen trozo de subida
    // (más del 10 %), una pausa de hasta 0,4 s no corta la repetición. Si en la pausa la barra
    // vuelve a bajar (más del 1 %), no es un estancamiento: es otro movimiento (p. ej. recolocarla).
    const hueco = Math.max(2, Math.round(0.4 / dt));
    const quedaAbajo = (i) => yArriba[i] - yArriba[a.i] > 0.1 * amp;
    const quedaArriba = (i) => yArriba[b.i] - yArriba[i] > 0.1 * amp;
    const baja = (i, j) => yArriba[i] - Math.min(...yArriba.slice(Math.min(i, j), Math.max(i, j) + 1)) > 0.01 * amp;
    for (;;) {
      while (ini > a.i && (sube(ini - 1) || (ini - 2 >= a.i && sube(ini - 2)))) ini--;
      if (ini <= a.i || !quedaAbajo(ini)) break;
      let j = ini - 2;
      while (j > a.i && ini - j <= hueco && !sube(j)) j--;
      if (j <= a.i || ini - j > hueco || baja(ini, j)) break;
      ini = j + 1;
    }
    for (;;) {
      while (fin < b.i && (sube(fin) || (fin + 1 < b.i && sube(fin + 1)))) fin++;
      if (fin >= b.i || !quedaArriba(fin)) break;
      let j = fin + 1;
      while (j < b.i && j - fin <= hueco && !sube(j)) j++;
      if (j >= b.i || j - fin > hueco || baja(fin, j)) break;
      fin = j;
    }
    // El arranque real cae entre el fotograma anterior a «ini» y «ini» (y lo mismo al final):
    // se suma medio intervalo por cada lado para no recortar la subida.
    const medio = (i) => (i > 0 && i < t.length ? (t[i] - t[i - 1]) / 2 : 0);
    const dur = t[fin] - t[ini] + (ini > a.i ? medio(ini) : 0) + (fin < b.i ? medio(fin + 1) : 0);
    if (dur < 0.15) continue; // ninguna repetición con carga dura menos de 0,15 s: es un salto del seguimiento
    fases.push({ ini, fin, amp: yArriba[fin] - yArriba[ini], dur, pico: v[ip] });
  }
  if (!fases.length) return { reps: [], unidad: mPorPx ? 'm/s' : null, perdida: null, incluidas: 0, calibrada: !!cal };

  // Las subidas muy cortas (p. ej. colocar la barra) no cuentan por defecto.
  const ampMax = Math.max(...fases.map((x) => x.amp));
  const excluidas = new Set(barra.excluidas || []);
  const clave = (x) => tr.tiempos[x.ini].toFixed(2);
  const reps = fases.map((x) => {
    const escala = mPorPx || 1;
    return {
      iIni: x.ini, iFin: x.fin, // índices internos (para la pausa entre repeticiones)
      clave: clave(x),
      inicio: tr.tiempos[x.ini], // tiempo del vídeo (para saltar a la repetición)
      fin: tr.tiempos[x.fin],
      recorrido: mPorPx ? x.amp * mPorPx * 100 : x.amp, // cm o px
      duracion: x.dur,
      vMedia: (x.amp * escala) / x.dur,
      vPico: x.pico * escala,
      incluida: x.amp >= ampMax * 0.4 && !excluidas.has(clave(x)),
    };
  });
  // Excluir/incluir a mano tiene prioridad sobre la regla automática.
  const forzadas = new Set((barra.incluidasAMano || []));
  for (const r of reps) if (forzadas.has(r.clave)) r.incluida = true;

  const validas = reps.filter((r) => r.incluida);
  validas.forEach((r, i) => { r.n = i + 1; });
  // Referencia: la repetición más rápida (lo habitual en entrenamiento por velocidad; la 1.ª a veces sale
  // lenta porque se arranca desde parado). La pérdida de cada repetición se cuenta desde ella.
  let ref = validas[0] || null;
  for (const r of validas) if (r.vMedia > ref.vMedia) ref = r;
  const vRef = ref?.vMedia;
  for (const r of validas) r.perdida = vRef && r.n >= ref.n ? ((vRef - r.vMedia) / vRef) * 100 : null;
  const perdida = validas.length >= 2 && ref !== validas[validas.length - 1] ? validas[validas.length - 1].perdida : validas.length >= 2 ? 0 : null;

  // Pausa arriba: desde que termina la subida de una repetición hasta que empieza a bajar para la siguiente.
  // Se busca el punto más bajo entre las dos subidas; la bajada empieza la última vez que la barra está
  // todavía a menos de un 5 % del recorrido por debajo de su punto más alto.
  for (let k = 0; k + 1 < validas.length; k++) {
    const a = validas[k].iFin, b = validas[k + 1].iIni;
    if (b <= a) continue;
    let iBajo = a;
    for (let i = a; i <= b; i++) if (y[i] < y[iBajo]) iBajo = i;
    let alto = -Infinity;
    for (let i = a; i <= iBajo; i++) alto = Math.max(alto, y[i]);
    const amp = alto - y[iBajo];
    if (amp <= 0) continue;
    let iBaja = a;
    for (let i = a; i <= iBajo; i++) if (y[i] >= alto - 0.05 * amp) iBaja = i;
    validas[k].pausa = Math.max(0, t[iBaja] - t[a]); // segundos reales
  }
  return { reps, unidad: mPorPx ? 'm/s' : null, perdida, incluidas: validas.length, calibrada: !!cal, ref: ref ? { n: ref.n, vMedia: ref.vMedia } : null };
}

/** Resumen corto para el historial del cliente. */
export function resumenBarra(doc) {
  const a = analizarBarra(doc);
  if (!a || !a.incluidas) return null;
  const validas = a.reps.filter((r) => r.incluida);
  return {
    reps: a.incluidas,
    perdida: a.perdida,
    v1: a.unidad ? a.ref.vMedia : null,                // velocidad de la repetición más rápida
    vUltima: a.unidad ? validas[validas.length - 1].vMedia : null,
    caida: a.unidad ? caidaPorRep(validas) : null,     // m/s que pierde por repetición al final de la serie
    rir: doc.barra?.rirDeclarado ?? null,             // RIR que anotó el cliente en su diario
  };
}

// ---------------------------------------------------------------------------
// RIR con la velocidad mínima del cliente
// ---------------------------------------------------------------------------
// Cada persona llega al fallo en cada ejercicio a una velocidad parecida («velocidad mínima»). Si se conoce,
// el RIR de una serie sale de cuánto le falta a la última repetición para llegar a esa velocidad, sabiendo
// cuánta velocidad pierde por repetición. La velocidad mínima se aprende de sus series anteriores del mismo
// ejercicio en las que anotó el RIR (las de RIR 0–2 son las más fiables).

/** Velocidad que se pierde por repetición al final de la serie (m/s): recta por las últimas 5 repeticiones. */
export function caidaPorRep(validas) {
  const v = validas.map((r) => r.vMedia);
  if (v.length < 2) return null;
  const u = v.slice(-5);
  const n = u.length, mx = (n - 1) / 2, my = u.reduce((s, x) => s + x, 0) / n;
  let num = 0, den = 0;
  u.forEach((y, i) => { num += (i - mx) * (y - my); den += (i - mx) ** 2; });
  const recta = -num / den;
  const media = (v[0] - v[v.length - 1]) / (v.length - 1);
  // Si al final la velocidad apenas cae (o sube), se usa la caída media de toda la serie.
  const c = recta > 0.005 ? recta : media;
  return c > 0.005 ? c : null;
}

/**
 * Velocidad mínima a partir de series anteriores: [{ vUltima, caida, rir, fecha }].
 * Devuelve { v, n, series } o null.
 */
export function velocidadMinima(referencias) {
  const series = [];
  for (const r of referencias) {
    if (r.vUltima == null || r.rir == null || r.rir > 2) continue;
    if (r.rir > 0 && !r.caida) continue;
    series.push({ ...r, vmin: r.vUltima - r.rir * (r.caida || 0) });
  }
  if (!series.length) return null;
  const xs = series.map((x) => x.vmin).sort((a, b) => a - b);
  const m = xs.length >> 1;
  const v = xs.length % 2 ? xs[m] : (xs[m - 1] + xs[m]) / 2;
  return v > 0 ? { v, n: series.length, series } : null;
}

/** RIR estimado: cuántas repeticiones más harían falta para bajar de la última a la velocidad mínima. */
export function rirPorVelocidad(vUltima, caida, vmin) {
  if (vUltima == null || !caida || vmin == null) return null;
  return Math.max(0, (vUltima - vmin) / caida);
}

/** Para comparar nombres de ejercicio («Press banca» = «press  Banca»). */
export const claveEjercicio = (e) => (e || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Nivel de esfuerzo y RIR aproximado a partir de la pérdida de velocidad (en %).
 * RIR = repeticiones que quedaban en reserva. Es orientativo: depende del ejercicio y de la persona.
 */
export const NIVELES_ESFUERZO = [
  { hasta: 15, rango: 'Menos de 15 %', nombre: 'Muchas en reserva', rir: 'RIR ≈ 5 o más', color: '#16a34a' },
  { hasta: 25, rango: '15–25 %', nombre: 'Cansancio moderado', rir: 'RIR ≈ 3–4', color: '#65a30d' },
  { hasta: 40, rango: '25–40 %', nombre: 'Serie exigente', rir: 'RIR ≈ 1–2', color: '#d97706' },
  { hasta: Infinity, rango: 'Más de 40 %', nombre: 'Cerca del fallo', rir: 'RIR ≈ 0–1', color: '#dc2626' },
];
export function nivelEsfuerzo(perdida) {
  if (perdida == null) return null;
  return NIVELES_ESFUERZO.find((n) => Math.round(perdida) < n.hasta) || NIVELES_ESFUERZO[NIVELES_ESFUERZO.length - 1];
}
