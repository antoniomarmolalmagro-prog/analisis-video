// Test de salto: altura por tiempo de vuelo, RSI en saltos reactivos y asimetría en saltos a una pierna.
//
// Altura = g · t² / 8, con t = tiempo de vuelo (del despegue al aterrizaje). Es el método de las plataformas de
// contacto y de apps como My Jump. Para que valga hay que caer igual que se despega: piernas estiradas y puntas.
// Con 240 fps, un fotograma de error son unos 4 ms de vuelo (menos de 1 cm de altura); a 30 fps, unos 4 cm.

import { puntosDe, tiempoDe } from './esqueleto.js';

const G = 9.81;

/** ¿El nombre del ejercicio es un test de salto? */
export const esEjercicioSalto = (ej) => /salto|cmj|jump|\bsj\b|abalakov|rsi/i.test(ej || '');

export const TIPOS_SALTO = [
  { valor: 'cmj', nombre: 'CMJ (contramovimiento, manos en la cintura)' },
  { valor: 'sj', nombre: 'SJ (desde parado en sentadilla)' },
  { valor: 'abalakov', nombre: 'Abalakov (con brazos)' },
  { valor: 'reactivo', nombre: 'Saltos repetidos / drop jump (RSI)' },
  { valor: 'unipodal', nombre: 'A una pierna (asimetría)' },
];
export const nombreTipoSalto = (v) => (TIPOS_SALTO.find((t) => t.valor === v)?.nombre || 'Salto').replace(/ \(.*\)$/, '');

/** Datos de salto vacíos de un análisis. */
export const SALTO_VACIO = {
  tipo: 'cmj',
  factorLento: 1,
  eventos: [], // { id, t, tipo: 'despegue' | 'aterrizaje', lado?: 'izq' | 'dcha', caida?: true (aterrizaje al bajar del cajón), auto?: true }
};

const altura = (vuelo) => (G * vuelo * vuelo) / 8; // m

/**
 * Saltos a partir de las marcas: cada despegue con el aterrizaje siguiente.
 * Devuelve { saltos: [{ n, despegue, aterrizaje, vuelo (s), altura (cm), contacto (s)?, rsi?, lado? }], resumen, avisos }.
 */
export function calcularSaltos(salto) {
  const f = salto.factorLento || 1;
  const ev = [...(salto.eventos || [])].sort((a, b) => a.t - b.t);
  const saltos = [];
  const avisos = [];
  let ultimoAterrizaje = null;
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    if (e.tipo === 'aterrizaje') { ultimoAterrizaje = e; continue; }
    const sig = ev[i + 1];
    if (!sig || sig.tipo !== 'aterrizaje') { avisos.push('Hay un despegue sin aterrizaje marcado después.'); continue; }
    const vuelo = (sig.t - e.t) / f;
    if (vuelo <= 0.05 || vuelo > 1.2) { avisos.push(`Un salto tiene un vuelo raro (${Math.round(vuelo * 1000)} ms): revisa sus marcas o la velocidad del vídeo.`); continue; }
    const s = { n: saltos.length + 1, despegue: e.t, aterrizaje: sig.t, vuelo, altura: altura(vuelo) * 100, lado: e.lado || null, idD: e.id, idA: sig.id };
    // Contacto: del aterrizaje anterior (de otro salto o de la caída del cajón en el drop jump) a este despegue.
    // Hasta 1,5 s: un drop jump mal hecho (amortiguando mucho) puede pasar casi un segundo en el suelo.
    if (ultimoAterrizaje) {
      const c = (e.t - ultimoAterrizaje.t) / f;
      if (c > 0.05 && c < 1.5) { s.contacto = c; s.rsi = (s.altura / 100) / c; s.desdeCaida = !!ultimoAterrizaje.caida; s.tCaida = ultimoAterrizaje.t; }
    }
    saltos.push(s);
    ultimoAterrizaje = sig;
    i++;
  }
  return { saltos, resumen: resumirSaltos(saltos, salto.tipo), avisos: [...new Set(avisos)] };
}

const media = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

/** Mejor salto, media, RSI y asimetría. */
export function resumirSaltos(saltos, tipo) {
  if (!saltos.length) return null;
  const alturas = saltos.map((s) => s.altura);
  const r = { tipo, n: saltos.length, mejor: Math.max(...alturas), media: media(alturas) };
  const conRsi = saltos.filter((s) => s.rsi != null);
  if (conRsi.length) {
    r.rsi = Math.max(...conRsi.map((s) => s.rsi));
    r.rsiMedia = media(conRsi.map((s) => s.rsi));
    r.contactoMedio = media(conRsi.map((s) => s.contacto)) * 1000;
  }
  const izq = saltos.filter((s) => s.lado === 'izq').map((s) => s.altura);
  const dcha = saltos.filter((s) => s.lado === 'dcha').map((s) => s.altura);
  if (izq.length) r.izq = Math.max(...izq);
  if (dcha.length) r.dcha = Math.max(...dcha);
  if (izq.length && dcha.length) r.asimetria = (Math.abs(r.izq - r.dcha) / Math.max(r.izq, r.dcha)) * 100;
  return r;
}

/** Comparación con los tests anteriores del mismo tipo: { mediaAnterior, n, cambio (%) } o null. */
export function compararConHistorial(resumen, anteriores) {
  if (!resumen) return null;
  const previos = anteriores.filter((a) => a.tipo === resumen.tipo && a.mejor);
  if (!previos.length) return null;
  const m = media(previos.map((a) => a.mejor));
  return { mediaAnterior: m, n: previos.length, cambio: ((resumen.mejor - m) / m) * 100 };
}

/**
 * Detección automática con el esqueleto: el cuerpo está en el aire cuando el punto más bajo de los pies
 * se separa del suelo. Despegue = último fotograma con el pie en el suelo; aterrizaje = primero de vuelta.
 * opciones: { factorLento, ini, fin, unipodal }. Devuelve { eventos, avisos }.
 */
export function detectarSaltos(esq, { factorLento = 1, ini = null, fin = null, unipodal = false, reactivo = false } = {}) {
  if (!esq) return { eventos: [], avisos: ['Primero hay que detectar el esqueleto.'] };
  const j0 = ini == null ? 0 : Math.max(0, Math.floor((ini * esq.fps - esq.i0) / esq.paso));
  const j1 = fin == null ? esq.n : Math.min(esq.n, Math.ceil((fin * esq.fps - esq.i0) / esq.paso));
  const muestrasPorSeg = esq.fps / esq.paso;
  const f = factorLento || 1;
  const seg = (real) => real * f * muestrasPorSeg;

  // Por muestra: punto más bajo de los pies (mayor y), de qué pie es, y largo de la pierna.
  const bajo = [], pieBajo = [], piernas = [];
  for (let j = j0; j < j1; j++) {
    const p = puntosDe(esq, j);
    if (!p) { bajo.push(null); pieBajo.push(null); continue; }
    let max = -Infinity, lado = null;
    for (const [l, S] of [['izq', 'Izq'], ['dcha', 'Dcha']]) {
      const y = Math.max(p[`talon${S}`][1], p[`pie${S}`][1]);
      if (y > max) { max = y; lado = l; }
      const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      piernas.push(d(p[`cadera${S}`], p[`rodilla${S}`]) + d(p[`rodilla${S}`], p[`tobillo${S}`]));
    }
    bajo.push(max); pieBajo.push(lado);
  }
  const validos = bajo.filter((y) => y != null).sort((a, b) => a - b);
  if (validos.length < 10) return { eventos: [], avisos: ['No se ha encontrado a la persona en el vídeo.'] };
  piernas.sort((a, b) => a - b);
  const pierna = piernas[piernas.length >> 1];
  const sueloGlobal = validos[Math.floor(validos.length * 0.75)];
  const tol = 0.03 * pierna; // ≈ 2–3 cm

  // Mediana móvil de 3 para quitar saltos sueltos de la IA.
  const y = bajo.map((v, i) => {
    const w = [bajo[i - 1], v, bajo[i + 1]].filter((x) => x != null).sort((a, b) => a - b);
    return w.length ? w[w.length >> 1] : null;
  });
  // Nivel del suelo en cada momento. No vale uno solo para todo el vídeo: si la persona se acerca o se aleja de
  // la cámara, el suelo «se mueve» en la imagen, y en saltos pequeños (pogos) eso los esconde. Se toman los
  // puntos más bajos de los pies (cada apoyo, máximos locales de y) y se une uno con el siguiente.
  const radioM = Math.max(2, Math.round(seg(0.15)));
  const maximos = [];
  for (let i = 0; i < y.length; i++) {
    if (y[i] == null) continue;
    let es = true;
    for (let k = Math.max(0, i - radioM); k <= Math.min(y.length - 1, i + radioM) && es; k++) if (y[k] != null && y[k] > y[i]) es = false;
    // En una racha de valores iguales (de pie, quieto) basta con uno de cada pocos.
    // Solo apoyos en el suelo de verdad: no el cajón o escalón (muy por encima del suelo habitual).
    if (es && y[i] >= sueloGlobal - 0.2 * pierna && (!maximos.length || i - maximos[maximos.length - 1] > radioM || y[i] !== y[maximos[maximos.length - 1]])) maximos.push(i);
  }
  // ¿Se mueve de verdad el suelo en la imagen? Si los apoyos están todos a la misma altura (cámara quieta y la
  // persona en el sitio), un suelo único es más fiable (no confunde pasos ni el cajón).
  const vals = maximos.map((i) => y[i]).sort((a, b) => a - b);
  const seMueve = vals.length >= 4 && vals[Math.floor(vals.length * 0.9)] - vals[Math.floor(vals.length * 0.1)] > 0.08 * pierna;
  const sueloArr = new Array(y.length);
  if (!maximos.length || !seMueve) sueloArr.fill(sueloGlobal);
  else {
    let m = 0;
    for (let i = 0; i < y.length; i++) {
      while (m + 1 < maximos.length && maximos[m + 1] <= i) m++;
      const a = maximos[m], b = maximos[Math.min(m + 1, maximos.length - 1)];
      if (i <= a || a === b) sueloArr[i] = y[a];
      else sueloArr[i] = y[a] + ((y[b] - y[a]) * (i - a)) / (b - a);
    }
  }
  const suelo = (i) => sueloArr[Math.min(sueloArr.length - 1, Math.max(0, i))];
  const enAire = y.map((v, i) => v != null && v < suelo(i) - tol);

  const eventos = [];
  const avisos = [];
  const muestras = []; // { despegue, aterrizaje } en muestras, para buscar la caída del cajón
  const id = () => Math.random().toString(36).slice(2);
  for (let i = 0; i < enAire.length; i++) {
    if (!enAire[i] || (i > 0 && enAire[i - 1])) continue;
    let k = i;
    while (k + 1 < enAire.length && enAire[k + 1]) k++;
    // El umbral (tol) evita confundir el temblor de la IA con un salto, pero recorta el vuelo: se afina con un
    // umbral más fino, buscando el último fotograma en el suelo antes y el primero después.
    // Con el suelo que se mueve, la IA tiembla más en los apoyos: umbral algo más ancho.
    const fino = Math.max(1.5, (seMueve ? 0.03 : 0.012) * pierna);
    let despegue = i - 1, aterrizaje = k + 1;
    const inicio = i;
    while (despegue > 0 && y[despegue] != null && y[despegue] < suelo(despegue) - fino) despegue--;
    while (aterrizaje < enAire.length - 1 && y[aterrizaje] != null && y[aterrizaje] < suelo(aterrizaje) - fino) aterrizaje++;
    i = k;
    if (despegue < 0 || aterrizaje >= enAire.length) continue; // cortado por el borde del tramo
    const vuelo = (aterrizaje - despegue) / (f * muestrasPorSeg);
    if (vuelo < 0.12 || vuelo > 1.2) continue; // demasiado corto (paso, ruido) o largo (fuera de imagen)
    // Debe subir de verdad: al menos 5 cm (≈ 7 % de la pierna).
    let pico = Infinity;
    for (let m = inicio; m <= k; m++) pico = Math.min(pico, y[m]);
    if (suelo(inicio) - pico < 0.07 * pierna) continue;
    // La IA tiene que haber visto a la persona en casi todo el salto (si no, son pasos cerca de la cámara,
    // con el cuerpo cortado, y la mediana rellena huecos inventando un «vuelo»).
    const desde = Math.max(0, despegue - Math.round(seg(0.3)));
    let vistos = 0;
    for (let m = desde; m <= aterrizaje; m++) if (bajo[m] != null) vistos++;
    if (vistos < 0.8 * (aterrizaje - desde + 1)) continue;
    const lado = unipodal ? pieBajo[despegue] : undefined;
    eventos.push({ id: id(), t: tiempoDe(esq, j0 + despegue), tipo: 'despegue', ...(lado ? { lado } : {}), auto: true });
    eventos.push({ id: id(), t: tiempoDe(esq, j0 + aterrizaje), tipo: 'aterrizaje', auto: true });
    muestras.push({ despegue, aterrizaje });
  }

  // Drop jump: antes de cada salto, ¿llegó al suelo cayendo desde un cajón o escalón? Se busca hacia atrás el
  // primer fotograma de pie en el suelo y se comprueba que justo antes (medio segundo) los pies estaban en alto.
  // Ese fotograma es el aterrizaje de la caída: desde ahí hasta el despegue es el tiempo de contacto.
  if (reactivo) {
    const fino = Math.max(1.5, 0.012 * pierna);
    const ventana = Math.max(2, Math.round(seg(0.5)));
    muestras.forEach((m, k) => {
      let s0 = m.despegue;
      while (s0 > 0 && y[s0 - 1] != null && y[s0 - 1] >= suelo(s0 - 1) - fino) s0--;
      if (k > 0 && s0 <= muestras[k - 1].aterrizaje + 1) return; // viene de otro salto: ya está el aterrizaje
      let enAlto = false;
      for (let i = Math.max(0, s0 - ventana); i < s0; i++) if (y[i] != null && y[i] < suelo(s0) - 0.08 * pierna) enAlto = true;
      const contacto = (m.despegue - s0) / (f * muestrasPorSeg);
      if (!enAlto || contacto < 0.05 || contacto >= 1.5) return;
      eventos.push({ id: id(), t: tiempoDe(esq, j0 + s0), tipo: 'aterrizaje', caida: true, auto: true });
    });
    eventos.sort((a, b) => a.t - b.t);
  }
  if (!eventos.length) avisos.push('No se han encontrado saltos. ¿Se ven los pies en todo el vídeo y la cámara está quieta?');
  if (muestrasPorSeg * f < 100) {
    avisos.push(`A ${Math.round(muestrasPorSeg * f)} fps reales cada fotograma son ${Math.round(1000 / (muestrasPorSeg * f))} ms de vuelo (unos ${Math.round(G * 0.5 * (1 / (muestrasPorSeg * f)) / 4 * 100)} cm de altura): mejor grabar en cámara lenta.`);
  }
  if (unipodal) avisos.push('A una pierna: comprueba que el pie (izq./dcho.) de cada salto es el correcto; la IA a veces los confunde de perfil.');
  return { eventos, avisos };
}
