// Carrera automática: detecta los contactos y despegues de cada pie a partir del esqueleto (IA),
// y calcula con los datos del atleta (altura, velocidad de la cinta) la oscilación vertical y la longitud del paso.
//
// Idea:
// - Mientras un pie está apoyado en la cinta, es el punto más bajo de la pierna en la imagen y casi no sube ni baja.
// - CONTACTO: el primer fotograma en que el pie llega al nivel de la cinta (deja de bajar).
// - DESPEGUE: el último fotograma en que la punta del pie sigue a ese nivel.
// - De perfil, la IA a veces confunde la pierna izquierda con la derecha. Por eso los contactos de los dos pies se
//   juntan en una sola lista y se reparten alternando izquierda/derecha, con el orden que más coincide con la IA.
//
// Precisión: depende de los fotogramas por segundo REALES. En cámara lenta de 240 fps, unos 4 ms; a velocidad
// normal (30 fps), unos 33 ms: la cadencia sigue siendo buena, pero los tiempos de contacto no.

import { puntosDe, tiempoDe } from './esqueleto.js';

// Proporciones del cuerpo (Drillis y Contini): altura del trocánter 0,530·H y del tobillo 0,039·H,
// así que muslo + pierna ≈ 0,491 de la altura.
const PIERNA_SOBRE_ALTURA = 0.491;

const LADOS = [['izq', 'Izq'], ['dcha', 'Dcha']];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mediana = (xs) => {
  const v = xs.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

/** Rellena los huecos (null) interpolando entre los valores vecinos. */
function rellenar(xs) {
  const r = xs.slice();
  let ultimo = -1;
  for (let i = 0; i < r.length; i++) {
    if (r[i] == null) continue;
    if (ultimo === -1) for (let k = 0; k < i; k++) r[k] = r[i];
    else for (let k = ultimo + 1; k < i; k++) r[k] = r[ultimo] + ((r[i] - r[ultimo]) * (k - ultimo)) / (i - ultimo);
    ultimo = i;
  }
  if (ultimo === -1) return null;
  for (let k = ultimo + 1; k < r.length; k++) r[k] = r[ultimo];
  return r;
}

function suavizar(xs, ventana) {
  if (ventana <= 1) return xs.slice();
  const m = ventana >> 1;
  return xs.map((_, i) => {
    let s = 0, n = 0;
    for (let k = Math.max(0, i - m); k <= Math.min(xs.length - 1, i + m); k++) { s += xs[k]; n++; }
    return s / n;
  });
}

/** Mediana móvil (quita saltos de uno o dos fotogramas). */
function medianaMovil(xs, ventana) {
  if (ventana <= 1) return xs.slice();
  const m = ventana >> 1;
  return xs.map((_, i) => mediana(xs.slice(Math.max(0, i - m), i + m + 1)));
}

/** Series que se usan del esqueleto, por muestra. */
function series(esq, j0, j1) {
  const n = j1 - j0;
  const crudo = [];
  const piernas = [], tibias = [], sentido = [], caderaX = [];
  for (let j = j0; j < j1; j++) {
    const p = puntosDe(esq, j);
    crudo.push(p);
    if (!p) continue;
    for (const [, S] of LADOS) {
      piernas.push(dist(p[`cadera${S}`], p[`rodilla${S}`]) + dist(p[`rodilla${S}`], p[`tobillo${S}`]));
      tibias.push(dist(p[`rodilla${S}`], p[`tobillo${S}`]));
      sentido.push(p[`pie${S}`][0] - p[`talon${S}`][0]); // la punta del pie apunta hacia donde corre
    }
    caderaX.push((p.caderaIzq[0] + p.caderaDcha[0]) / 2);
  }
  const tibia = mediana(tibias), pierna = mediana(piernas);
  const lado = {};
  for (const [l, S] of LADOS) {
    const talonX = [], talonY = [], puntaX = [], puntaY = [];
    for (const p of crudo) {
      // Punto imposible (la IA se despista, p. ej. con la barra de la cinta): el pie no puede estar por encima
      // de la rodilla ni a una distancia de ella muy distinta de lo que mide la tibia.
      const cx = p ? (p.caderaIzq[0] + p.caderaDcha[0]) / 2 : 0, cy = p ? (p.caderaIzq[1] + p.caderaDcha[1]) / 2 : 0;
      const ok = p && p[`talon${S}`][1] - p[`rodilla${S}`][1] > 0.5 * tibia && p[`pie${S}`][1] - p[`rodilla${S}`][1] > 0.5 * tibia
        && Math.abs(dist(p[`rodilla${S}`], p[`tobillo${S}`]) - tibia) < 0.35 * tibia
        // ni muy lejos de la cadera en horizontal, ni a la altura de la rodilla
        && Math.abs(p[`talon${S}`][0] - cx) < 0.8 * pierna && p[`talon${S}`][1] - cy > 0.55 * pierna;
      talonX.push(ok ? p[`talon${S}`][0] : null); talonY.push(ok ? p[`talon${S}`][1] : null);
      puntaX.push(ok ? p[`pie${S}`][0] : null); puntaY.push(ok ? p[`pie${S}`][1] : null);
    }
    lado[l] = { talonX, talonY, puntaX, puntaY };
  }
  const cadera = crudo.map((p) => (p ? (p.caderaIzq[1] + p.caderaDcha[1]) / 2 : null));
  const xs = caderaX.filter(Number.isFinite);
  return {
    n, lado, cadera, pierna, tibia,
    sentido: Math.sign(mediana(sentido) || 1), // +1: corre hacia la derecha de la imagen
    recorridoCadera: xs.length ? Math.max(...xs) - Math.min(...xs) : 0,
  };
}

/**
 * Detecta contactos y despegues.
 * opciones: { factorLento (1 = velocidad real), ini, fin (segundos del vídeo; por defecto todo lo detectado) }
 * Devuelve { eventos: [{ id, t, tipo, lado, auto: true }], avisos: [texto], factorSugerido, cinta }.
 */
export function detectarContactos(esq, { factorLento = 1, ini = null, fin = null } = {}) {
  const avisos = [];
  const nada = (texto) => ({ eventos: [], avisos: [texto], factorSugerido: null });
  if (!esq) return nada('Primero hay que detectar el esqueleto.');
  const muestrasPorSeg = esq.fps / esq.paso; // muestras por segundo de VÍDEO
  const j0 = ini == null ? 0 : Math.max(0, Math.floor(((ini * esq.fps) - esq.i0) / esq.paso));
  const j1 = fin == null ? esq.n : Math.min(esq.n, Math.ceil(((fin * esq.fps) - esq.i0) / esq.paso));
  if (j1 - j0 < 10) return nada('El tramo es demasiado corto.');
  const s = series(esq, j0, j1);
  if (!s.pierna) return nada('No se ha encontrado a la persona en el vídeo.');

  const f = factorLento || 1;
  const seg = (real) => real * f * muestrasPorSeg; // segundos REALES → número de muestras
  const filtro = Math.max(3, Math.round(seg(0.025)) | 1);
  const tol = 0.03 * s.pierna;   // «a nivel de la cinta»: a menos de un 3 % de la pierna (≈ 2–3 cm)
  // Un mismo pie no vuelve a apoyar antes de 0,45 s reales (eso serían más de 260 pasos/min).
  const separacion = Math.max(3, Math.round(seg(0.45)));
  // En cinta el corredor se queda en el sitio; corriendo por el suelo, la cadera cruza la imagen.
  const cinta = s.recorridoCadera < 1.5 * s.pierna;

  const candidatos = cinta ? apoyosEnCinta(s, seg, filtro, tol) : apoyosEnSuelo(s, seg, filtro, tol, separacion);
  candidatos.sort((a, b) => a.c - b.c);

  // Duplicados: si la IA cruza las piernas, el mismo apoyo aparece en los dos pies.
  const minPaso = seg(0.2); // nadie da más de 300 pasos/min
  const apoyos = [];
  for (const k of candidatos) {
    const prev = apoyos[apoyos.length - 1];
    if (prev && k.c - prev.c < minPaso) continue;
    apoyos.push(k);
  }
  if (apoyos.length < 2) return nada('No se han encontrado apoyos claros. ¿Se ven bien los pies durante todo el vídeo?');

  // Pasos que faltan: un hueco de casi dos pasos cambia el orden izquierda/derecha.
  const huecos = apoyos.slice(1).map((a, i) => a.c - apoyos[i].c);
  const pasoTipico = mediana(huecos);
  const orden = [0];
  let faltan = 0;
  for (let i = 1; i < apoyos.length; i++) {
    const pasos = Math.max(1, Math.round(huecos[i - 1] / pasoTipico));
    if (pasos > 1) faltan += pasos - 1;
    orden.push(orden[i - 1] + pasos);
  }
  if (faltan) avisos.push(`Parece que falta${faltan > 1 ? 'n' : ''} ${faltan} apoyo${faltan > 1 ? 's' : ''} por detectar (pie tapado o borroso). Revisa las marcas.`);
  // Reparto izquierda/derecha: se alterna, empezando por el pie que más coincide con lo que dice la IA.
  const coincide = (empieza) => apoyos.filter((a, i) => (orden[i] % 2 === 0 ? empieza : otro(empieza)) === a.ladoIA).length;
  const empieza = coincide('izq') >= coincide('dcha') ? 'izq' : 'dcha';

  const eventos = [];
  const id = () => Math.random().toString(36).slice(2);
  apoyos.forEach((a, i) => {
    const lado = orden[i] % 2 === 0 ? empieza : otro(empieza);
    eventos.push({ id: id(), t: tiempoDe(esq, j0 + a.c), tipo: 'contacto', lado, auto: true });
    if (!a.sinDespegue) eventos.push({ id: id(), t: tiempoDe(esq, j0 + a.d), tipo: 'despegue', lado, auto: true });
  });

  // ¿Cámara lenta sin indicar? A velocidad real nadie corre por debajo de ~120 pasos/min.
  const cadencia = (60 * muestrasPorSeg * f) / pasoTipico;
  let factorSugerido = null;
  if (cadencia < 120) {
    const opciones = [2, 4, 8].map((k) => ({ k, c: cadencia * k })).filter((o) => o.c >= 140 && o.c <= 220);
    if (opciones.length) factorSugerido = opciones[0].k;
  }
  if (f === 1 && muestrasPorSeg < 50 && !factorSugerido) {
    avisos.push('El vídeo va a velocidad real y a pocos fotogramas por segundo: la cadencia es fiable, pero los tiempos de contacto y de vuelo son aproximados (±1 fotograma ≈ ' + Math.round(1000 / muestrasPorSeg) + ' ms). Mejor grabar en cámara lenta.');
  }
  return { eventos, avisos, factorSugerido, cinta };
}

/**
 * En cinta. No se fía de qué pie es cuál (la IA los cruza): en cada fotograma mira el pie más adelantado y el más
 * atrasado. El más adelantado avanza hasta que apoya y luego la cinta se lo lleva hacia atrás, hasta que el otro pie
 * lo adelanta: cada máximo es un contacto. El más atrasado retrocede hasta despegar: cada mínimo es un despegue.
 */
function apoyosEnCinta(s, seg, filtro, tol) {
  const n = s.n;
  const pies = LADOS.map(([l]) => {
    const L = s.lado[l];
    return {
      l,
      u: L.talonX.map((x, i) => (x == null || L.puntaX[i] == null ? null : Math.max(s.sentido * x, s.sentido * L.puntaX[i]))),
      y: L.talonY.map((y, i) => (y == null || L.puntaY[i] == null ? null : Math.max(y, L.puntaY[i]))),
      punta: L.puntaY,
    };
  });
  // Nivel de la cinta: donde están los pies la mayor parte del apoyo (lo más bajo de la imagen).
  const ys = pies.flatMap((p) => p.y.filter((y) => y != null)).sort((a, b) => a - b);
  const suelo = ys[Math.floor(ys.length * 0.9)];
  const delante = [], detras = [], yDelante = [], yDetras = [], ladoDelante = [];
  for (let i = 0; i < n; i++) {
    const todos = pies.filter((p) => p.u[i] != null);
    // El pie que va a apoyar llega cerca de la cinta; uno «adelantado» a la altura de la rodilla es un error de la IA.
    const v = todos.filter((p) => p.y[i] >= suelo - 0.25 * s.pierna);
    if (todos.length > 1 && v.length) {
      // Para el pie de atrás (despegue) sirven los dos, aunque esté subiendo.
      const b = todos.reduce((m, p) => (p.u[i] < m.u[i] ? p : m), todos[0]);
      detras.push(b.u[i]); yDetras.push(b.punta[i]);
    } else { detras.push(null); yDetras.push(null); }
    if (!v.length) { delante.push(null); yDelante.push(null); ladoDelante.push(null); continue; }
    const a = v.reduce((m, p) => (p.u[i] > m.u[i] ? p : m), v[0]);
    delante.push(a.u[i]); yDelante.push(a.y[i]); ladoDelante.push(a.l);
  }
  const D = rellenar(delante), T = rellenar(detras), YD = rellenar(yDelante), YT = rellenar(yDetras);
  if (!D || !YD) return [];
  const u = medianaMovil(D, filtro), yd = medianaMovil(YD, filtro);
  const ut = T ? medianaMovil(T, filtro) : null, yt = YT ? medianaMovil(YT, filtro) : null;
  const semi = Math.max(2, Math.round(seg(0.12))); // entre dos contactos (de pies distintos) hay al menos ~0,24 s
  const picos = [];
  for (let i = semi; i < n - semi; i++) { // lejos de los bordes del tramo: allí un apoyo puede estar cortado
    let max = true, min = Infinity;
    for (let k = Math.max(0, i - semi); k <= Math.min(n - 1, i + semi) && max; k++) if (u[k] > u[i] || (u[k] === u[i] && k < i)) max = false;
    if (!max) continue;
    for (let k = Math.max(0, i - 2 * semi); k <= Math.min(n - 1, i + 2 * semi); k++) min = Math.min(min, u[k]);
    if (u[i] - min < 0.12 * s.pierna) continue; // con la cámara en diagonal el pie parece avanzar menos
    picos.push(i);
  }
  const res = [];
  picos.forEach((p, k) => {
    const sig = picos[k + 1] ?? n - 1;
    // Contacto: el pie ya no avanza; si todavía no ha bajado a la cinta, se espera a que baje.
    const finBusca = Math.min(sig, p + Math.round(seg(0.12)));
    let nivel = -Infinity;
    for (let i = p; i <= finBusca; i++) nivel = Math.max(nivel, yd[i]);
    let c = p;
    while (c < finBusca && yd[c] < nivel - tol) c++;
    // Despegue de ESTE pie: cuando, ya atrasado, la punta deja la cinta (antes del siguiente contacto).
    let d = null;
    if (ut && yt && k + 1 < picos.length) {
      // Justo después del contacto, el pie más atrasado es todavía el otro (que ya va por el aire). Este pie pasa a
      // ser el más atrasado cuando el otro lo adelanta (ahí el más atrasado está lo más adelante posible).
      let iCruce = c;
      for (let i = c; i < sig; i++) if (ut[i] > ut[iCruce]) iCruce = i;
      let iMin = iCruce;
      for (let i = iCruce; i < sig; i++) if (ut[i] < ut[iMin]) iMin = i;
      let nivelP = -Infinity;
      for (let i = iCruce; i <= iMin; i++) nivelP = Math.max(nivelP, yt[i]);
      d = iMin;
      while (d > iCruce && yt[d] < nivelP - tol) d--;
      if (d <= c) d = null;
    }
    if (c <= 0 || c >= n - 1) return;
    res.push({ c, d: d ?? Math.min(n - 1, c + 1), sinDespegue: d == null, ladoIA: ladoDelante[p] });
  });
  return res;
}

/** Corriendo por el suelo (cámara fija, el corredor cruza la imagen): el pie apoyado es el punto más bajo. */
function apoyosEnSuelo(s, seg, filtro, tol, separacion) {
  const res = [];
  for (const [l] of LADOS) {
    const L = s.lado[l];
    const cy = rellenar(L.talonY), py = rellenar(L.puntaY);
    if (!cy || !py) continue;
    const bajo = medianaMovil(cy.map((y, i) => Math.max(y, py[i])), filtro);
    const punta = medianaMovil(py, filtro);
    const m = separacion >> 1;
    for (let i = 1; i < s.n - 1; i++) {
      let esPico = true;
      for (let k = Math.max(0, i - m); k <= Math.min(s.n - 1, i + m) && esPico; k++) if (bajo[k] > bajo[i] || (bajo[k] === bajo[i] && k < i)) esPico = false;
      if (!esPico) continue;
      let minimo = Infinity;
      for (let k = Math.max(0, i - separacion); k <= Math.min(s.n - 1, i + separacion); k++) minimo = Math.min(minimo, bajo[k]);
      if (bajo[i] - minimo < 0.08 * s.pierna) continue;
      let c = i;
      while (c > 0 && bajo[c - 1] >= bajo[i] - tol && i - c < separacion) c--;
      let nivelPunta = -Infinity;
      for (let k = c; k <= Math.min(s.n - 1, i + m); k++) nivelPunta = Math.max(nivelPunta, punta[k]);
      let d = i;
      while (d < s.n - 1 && punta[d + 1] >= nivelPunta - tol && d - c < separacion) d++;
      if (c <= 0 || d >= s.n - 1) continue;
      res.push({ c, d, ladoIA: l });
    }
  }
  return res;
}

const otro = (l) => (l === 'izq' ? 'dcha' : 'izq');

/**
 * Oscilación vertical (cm): cuánto sube y baja la cadera en cada paso (de un contacto al siguiente), mediana.
 * Necesita la altura del atleta para pasar de píxeles a centímetros. Devuelve null si no hay datos.
 * Supone la cámara quieta (en trípode).
 */
export function oscilacionVertical(esq, eventos, alturaCm) {
  if (!esq || !alturaCm) return null;
  const contactos = eventos.filter((e) => e.tipo === 'contacto').map((e) => e.t).sort((a, b) => a - b);
  if (contactos.length < 3) return null;
  const j = (t) => Math.floor(t * esq.fps + 0.01 - esq.i0) / esq.paso | 0;
  const ja = Math.max(0, j(contactos[0])), jb = Math.min(esq.n, j(contactos[contactos.length - 1]) + 1);
  const s = series(esq, ja, jb);
  if (!s.pierna) return null;
  const y = rellenar(s.cadera);
  if (!y) return null;
  const cmPorPx = (PIERNA_SOBRE_ALTURA * alturaCm) / s.pierna;
  const pasos = [];
  for (let i = 0; i + 1 < contactos.length; i++) {
    const a = j(contactos[i]) - ja, b = j(contactos[i + 1]) - ja;
    if (b - a < 2) continue;
    let max = -Infinity, min = Infinity;
    for (let k = a; k <= b; k++) { max = Math.max(max, y[k]); min = Math.min(min, y[k]); }
    pasos.push((max - min) * cmPorPx);
  }
  const cm = mediana(pasos);
  return cm == null ? null : { cm, pasos: pasos.length, pctPierna: (cm / (PIERNA_SOBRE_ALTURA * alturaCm)) * 100 };
}

/** Longitud del paso (m) en cinta: velocidad ÷ pasos por segundo. */
export function longitudPaso(velocidadKmh, cadencia) {
  if (!velocidadKmh || !cadencia) return null;
  return (velocidadKmh / 3.6) / (cadencia / 60);
}
