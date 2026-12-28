// Vídeo de conclusión del TEST DE SALTO para enseñárselo al cliente (sobre todo drop jump / saltos reactivos):
// portada, un salto a cámara lenta con el cronómetro del tiempo en el suelo, la gráfica del contacto de cada salto
// frente al objetivo, un resumen con semáforo, la conclusión y «Cómo lo vamos a mejorar».
// Usa las marcas de la pestaña «Salto» (automáticas o corregidas a mano).

import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { videoAuxiliar, buscar, centroFotograma, elegirCodecVideo } from './exportar.js';
import { calcularSaltos, nombreTipoSalto } from './salto.js';

const FPS = 30;
const FONDO = '#111111', TARJ = '#1e1e1e', BLANCO = '#ffffff', GRIS = '#a1a1aa';
const AMAR = '#ffd400', ROJO = '#e5484d', VERDE = '#30a46c', NARANJA = '#f5a524';
const F = (peso, tam) => `${peso} ${tam}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const aparece = (t, t0, d = 0.4) => cl((t - t0) / d);
const entraYSale = (t, dur, d = 0.3) => Math.min(aparece(t, 0, d), 1 - aparece(t, dur - d, d));
const media = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const seg = (s) => `${s.toFixed(2).replace('.', ',')} s`;
const cmTxt = (x) => `${Math.round(x)} cm`;

// Duraciones (segundos del vídeo final)
const D_PORTADA = 3.2, D_GRAFICA = 8, D_RESUMEN = 8, D_CONCLUSION = 9, D_MEJORA = 11, D_PAUSA_FINAL = 1.8;

// Objetivos orientativos en un trabajo reactivo (drop jump / saltos seguidos).
export const OBJETIVO_CONTACTO = 0.25; // s en el suelo
const RANGOS = {
  contacto: { bien: 0.25, regular: 0.4 },          // s, menos es mejor
  rsi: { bien: 1.5, regular: 1.0, mayorEsMejor: true },
};
const NOMBRE_SEMAFORO = { [VERDE]: 'Bien', [NARANJA]: 'Mejorable', [ROJO]: 'A trabajar' };
function semaforo(id, v) {
  const r = RANGOS[id];
  if (r.mayorEsMejor) return v >= r.bien ? VERDE : v >= r.regular ? NARANJA : ROJO;
  return v <= r.bien ? VERDE : v <= r.regular ? NARANJA : ROJO;
}

/** ¿Se puede crear el vídeo de salto? null si sí, o el motivo si no. */
export function motivoSinConclusionSalto(doc) {
  const { saltos } = calcularSaltos(doc.salto || { eventos: [] });
  if (!saltos.length) return 'Marca antes los saltos en la pestaña «Salto» (automático o a mano).';
  return null;
}

/** ¿Este análisis es un test de salto (para elegir qué vídeo de conclusión se crea)? */
export const hayTestDeSalto = (doc) => !!doc.salto && calcularSaltos(doc.salto).saltos.length > 0;

/**
 * Crea el MP4.
 * opciones: { url, doc, fps, cliente, fecha, alProgresar(fraccion), cancelado() } → { blob, avisos }
 */
export async function crearVideoConclusionSalto({ url, doc, fps, cliente, fecha, alProgresar, cancelado }) {
  const avisos = [];
  const salto = doc.salto;
  const factor = salto.factorLento || 1;
  const { saltos, resumen } = calcularSaltos(salto);
  const conContacto = saltos.filter((s) => s.contacto != null);
  const reactivo = salto.tipo === 'reactivo' || conContacto.length > 0;
  const contactoMedio = conContacto.length ? media(conContacto.map((s) => s.contacto)) : null;
  const rsiMedio = conContacto.length ? media(conContacto.map((s) => s.rsi)) : null;
  if (reactivo && !conContacto.length) avisos.push('No hay contactos medidos: marca el aterrizaje de la caída (o del salto anterior) para el tiempo en el suelo.');
  if (fps * factor < 100) avisos.push('Vídeo a velocidad real: los tiempos tienen un margen de ±1 fotograma (unos 35 ms).');

  // Saltos explosivos dentro de la serie (p. ej. pogos con un salto máximo cada pocos): bastante más altos
  // que el salto habitual.
  const ordAlt = saltos.map((s) => s.altura).sort((a, b) => a - b);
  const altTipica = ordAlt[(ordAlt.length - 1) >> 1];
  const explosivos = saltos.length >= 5 ? saltos.filter((s) => s.altura >= altTipica * 1.6) : [];
  const conExplosivos = explosivos.length >= 2 && explosivos.length <= saltos.length / 2;
  const normales = conExplosivos ? saltos.filter((s) => !explosivos.includes(s)) : saltos;
  const hayCaida = saltos.some((s) => s.desdeCaida);
  const titulo = hayCaida ? 'DROP JUMP' : reactivo && altTipica < 20 ? 'POGOS' : reactivo ? 'SALTOS REACTIVOS' : 'TEST DE SALTO';
  // Contacto «de base»: sin contar el apoyo justo antes de cada explosivo (se prepara más) ni el de después.
  const contactoBase = (() => {
    if (!conExplosivos) return null;
    const xs = conContacto.filter((s) => !explosivos.includes(s) && !explosivos.some((e) => e.n === s.n - 1)).map((s) => s.contacto);
    return xs.length ? media(xs) : null;
  })();
  const explConContacto = explosivos.filter((s) => s.contacto != null);

  // Salto que se enseña a cámara lenta: el mejor explosivo; si no hay, el de contacto mediano (representativo);
  // si no hay contactos, el mejor.
  let ejemplo;
  if (conExplosivos && explConContacto.length) {
    ejemplo = explConContacto.reduce((a, b) => (b.altura > a.altura ? b : a));
  } else if (conContacto.length) {
    const ord = [...conContacto].sort((a, b) => a.contacto - b.contacto);
    ejemplo = ord[(ord.length - 1) >> 1];
  } else {
    ejemplo = saltos.reduce((a, b) => (b.altura > a.altura ? b : a));
  }

  // Tendencia: ¿se alarga el contacto a lo largo de la serie?
  let seAlarga = false;
  if (conContacto.length >= 4) {
    const k = Math.max(1, Math.floor(conContacto.length / 3));
    const ini = media(conContacto.slice(0, k).map((s) => s.contacto)), fin = media(conContacto.slice(-k).map((s) => s.contacto));
    seAlarga = fin > ini * 1.15;
  }

  const video = await videoAuxiliar(url);
  const vw = video.videoWidth, vh = video.videoHeight, duracion = video.duration;
  const vertical = vh >= vw;
  const W = vertical ? 1080 : 1920, H = vertical ? 1920 : 1080;
  const esc = Math.max(W / vw, H / vh), ox = (W - vw * esc) / 2, oy = (H - vh * esc) / 2;

  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { alpha: false });

  // ---------- Utilidades de dibujo ----------
  const texto = (s, x, y, { f = F(600, 48), col = BLANCO, al = 'left', a = 1, bl = 'alphabetic' } = {}) => {
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.font = f;
    ctx.fillStyle = col;
    ctx.textAlign = al;
    ctx.textBaseline = bl;
    ctx.fillText(s, x, y);
    ctx.restore();
  };
  // Tipo de letra que hace que el texto quepa en «max» píxeles (lo reduce si hace falta).
  const cabe = (s, peso, tam, max) => {
    ctx.font = F(peso, tam);
    const w = ctx.measureText(s).width;
    return w <= max ? F(peso, tam) : F(peso, Math.floor((tam * max) / w));
  };
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  const chip = (s, x, y, { col = BLANCO, fondoChip = 'rgba(0,0,0,.72)', tam = 44, a = 1, al = 'left' } = {}) => {
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.font = F(700, tam);
    const w = ctx.measureText(s).width + tam * 0.9, h = tam * 1.75;
    const x0 = al === 'center' ? x - w / 2 : x;
    rr(x0, y, w, h, h * 0.3);
    ctx.fillStyle = fondoChip;
    ctx.fill();
    ctx.fillStyle = col;
    ctx.textBaseline = 'middle';
    ctx.fillText(s, x0 + tam * 0.45, y + h / 2 + 2);
    ctx.restore();
  };
  const fondo = (img, oscuro = 0) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, ox, oy, vw * esc, vh * esc);
    if (oscuro > 0) { ctx.fillStyle = `rgba(0,0,0,${oscuro})`; ctx.fillRect(0, 0, W, H); }
  };
  const negro = (a) => { if (a < 1) { ctx.fillStyle = `rgba(0,0,0,${1 - a})`; ctx.fillRect(0, 0, W, H); } };
  const punto = (p, col, r) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fill(); };

  // Espacio virtual de 960×1220 para las tarjetas (se escala para que quepa también en horizontal).
  const tarjetaK = Math.min(1, (H - 80) / 1260, (W - 80) / 1000);
  const enTarjeta = (dibujo) => {
    ctx.save();
    ctx.translate(W / 2 - 480 * tarjetaK, H / 2 - 610 * tarjetaK);
    ctx.scale(tarjetaK, tarjetaK);
    dibujo();
    ctx.restore();
  };

  // ---------- Tramo del salto de ejemplo ----------
  // Desde un poco antes de la caída (o del despegue) hasta un poco después del aterrizaje, a cámara lenta.
  const tCaida = ejemplo.contacto != null ? ejemplo.despegue - ejemplo.contacto * factor : null;
  const tIni = Math.max(0, (tCaida ?? ejemplo.despegue) - 0.5 * factor);
  const tFin = Math.min(duracion - 0.01, ejemplo.aterrizaje + 0.4 * factor);
  const lentitud = factor > 1 ? Math.min(factor, 4) : 3;
  const paso = factor / (lentitud * FPS);
  const nSalto = Math.max(1, Math.ceil((tFin - tIni) / paso));
  const nPausaFinal = Math.round(D_PAUSA_FINAL * FPS);

  // Cronómetro y barra del tiempo en el suelo, sobre el vídeo.
  const anchoBarra = Math.min(W - 120, 900), xBarra = (W - anchoBarra) / 2, yBarra = H - (vertical ? 300 : 170);
  const escalaBarra = Math.max(0.9, (ejemplo.contacto || 0) * 1.15); // segundos que caben en la barra
  const cronometro = (t) => {
    let fase, enSuelo = 0;
    if (tCaida != null && t < tCaida) fase = ejemplo.desdeCaida ? 'Cae del cajón' : 'En el aire';
    else if (tCaida != null && t < ejemplo.despegue) { fase = 'EN EL SUELO'; enSuelo = (t - tCaida) / factor; }
    else if (t < ejemplo.aterrizaje) { fase = 'EN EL AIRE'; enSuelo = ejemplo.contacto || 0; }
    else { fase = 'Aterriza'; enSuelo = ejemplo.contacto || 0; }
    chip(`Salto ${ejemplo.n} · ${fase}`, W / 2, vertical ? 120 : 50, { al: 'center', col: fase === 'EN EL SUELO' ? AMAR : BLANCO });
    if (ejemplo.contacto == null) return;
    // Tarjeta inferior: tiempo en el suelo frente al objetivo.
    ctx.save();
    rr(xBarra - 40, yBarra - 150, anchoBarra + 80, 250, 32);
    ctx.fillStyle = 'rgba(0,0,0,.75)';
    ctx.fill();
    ctx.restore();
    texto('Tiempo en el suelo', xBarra, yBarra - 90, { f: F(600, 40), col: GRIS });
    const colT = enSuelo <= OBJETIVO_CONTACTO ? VERDE : enSuelo <= RANGOS.contacto.regular ? NARANJA : ROJO;
    texto(seg(enSuelo), xBarra + anchoBarra, yBarra - 80, { f: F(800, 72), col: colT, al: 'right' });
    rr(xBarra, yBarra, anchoBarra, 34, 17);
    ctx.fillStyle = '#3f3f46';
    ctx.fill();
    const w = anchoBarra * cl(enSuelo / escalaBarra);
    if (w > 0) { rr(xBarra, yBarra, Math.max(w, 34), 34, 17); ctx.fillStyle = colT; ctx.fill(); }
    const xObj = xBarra + anchoBarra * (OBJETIVO_CONTACTO / escalaBarra);
    ctx.fillStyle = BLANCO;
    ctx.fillRect(xObj - 3, yBarra - 12, 6, 58);
    texto('objetivo 0,25 s', xObj, yBarra + 82, { f: F(600, 32), col: BLANCO, al: 'center' });
  };

  // ---------- Pantallas ----------
  const portada = (t, img) => {
    fondo(img, 0.6);
    const cy = H / 2;
    texto(titulo, W / 2, cy - 60, { f: cabe(titulo, 900, 130, W - 120), col: AMAR, al: 'center', a: aparece(t, 0.1) });
    const sub = conExplosivos ? 'Reactividad y explosividad' : reactivo ? '¿Eres reactivo al caer?' : nombreTipoSalto(salto.tipo);
    texto(sub, W / 2, cy + 60, { f: F(600, 52), al: 'center', a: aparece(t, 0.8) });
    const pie = [cliente, fecha && fecha.split('-').reverse().join('/')].filter(Boolean).join(' · ');
    if (pie) texto(pie, W / 2, cy + 150, { f: F(400, 38), col: '#d4d4d8', al: 'center', a: aparece(t, 1.4) });
  };

  // Gráfica: tiempo en el suelo de cada salto, con la línea del objetivo.
  const grafica = (t, a) => {
    ctx.fillStyle = FONDO;
    ctx.fillRect(0, 0, W, H);
    enTarjeta(() => {
      texto('TIEMPO EN EL SUELO', 480, 100, { f: F(800, 72), col: AMAR, al: 'center' });
      texto('en cada salto', 480, 165, { f: F(400, 40), col: GRIS, al: 'center' });
      const x0 = 90, x1 = 930, base = 1000, alto = 700;
      const maxV = Math.max(0.5, ...conContacto.map((s) => s.contacto)) * 1.12;
      const y = (v) => base - (v / maxV) * alto;
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(x0, base, x1 - x0, 3);
      const n = conContacto.length, hueco = (x1 - x0) / n, bw = Math.min(120, hueco * 0.62);
      conContacto.forEach((s, i) => {
        const q = aparece(t, 0.4 + i * Math.min(0.35, 3 / n), 0.5);
        if (q <= 0) return;
        const cx = x0 + hueco * (i + 0.5), h = (base - y(s.contacto)) * q;
        const col = semaforo('contacto', s.contacto);
        rr(cx - bw / 2, base - h, bw, h, [12, 12, 0, 0]);
        ctx.fillStyle = col;
        ctx.fill();
        // Con muchos saltos no caben todas las cifras: se ponen en vertical, en pequeño.
        if (n <= 10) texto(seg(s.contacto), cx, base - h - 18, { f: cabe(seg(s.contacto), 800, 36, hueco - 6), al: 'center', a: q });
        else {
          ctx.save();
          ctx.translate(cx + 9, base - h - 12);
          ctx.rotate(-Math.PI / 2);
          texto(s.contacto.toFixed(2).replace('.', ','), 0, 0, { f: F(700, 28), a: q });
          ctx.restore();
        }
        if (n <= 12 || s.n % 5 === 0 || i === 0) texto(n <= 10 ? `${s.n}.º` : `${s.n}`, cx, base + 50, { f: F(500, n <= 10 ? 34 : 30), col: GRIS, al: 'center' });
      });
      // Línea del objetivo
      const qo = aparece(t, 0.6 + n * Math.min(0.35, 3 / n), 0.5);
      if (qo > 0) {
        const yo = y(OBJETIVO_CONTACTO);
        ctx.save();
        ctx.globalAlpha *= qo;
        ctx.strokeStyle = VERDE;
        ctx.lineWidth = 6;
        ctx.setLineDash([22, 16]);
        ctx.beginPath(); ctx.moveTo(x0 - 20, yo); ctx.lineTo(x1 + 20, yo); ctx.stroke();
        ctx.restore();
        // Leyenda debajo del eje (para no tapar las barras).
        ctx.save();
        ctx.globalAlpha *= qo;
        ctx.strokeStyle = VERDE;
        ctx.lineWidth = 6;
        ctx.setLineDash([22, 16]);
        ctx.beginPath(); ctx.moveTo(250, 1100); ctx.lineTo(330, 1100); ctx.stroke();
        ctx.restore();
        texto('Objetivo: menos de 0,25 s', 350, 1112, { f: F(700, 38), col: VERDE, a: qo });
      }
      if (seAlarga && !conExplosivos) texto('El apoyo se alarga según avanza la serie', 480, 1190, { f: F(600, 38), col: NARANJA, al: 'center', a: aparece(t, 1.5 + n * Math.min(0.35, 3 / n)) });
    });
    negro(a);
  };

  // Gráfica de la altura de cada salto, con los explosivos resaltados.
  const graficaAltura = (t, a) => {
    ctx.fillStyle = FONDO;
    ctx.fillRect(0, 0, W, H);
    enTarjeta(() => {
      texto('ALTURA DE CADA SALTO', 480, 100, { f: cabe('ALTURA DE CADA SALTO', 800, 72, 900), col: AMAR, al: 'center' });
      texto('en amarillo, los explosivos', 480, 165, { f: F(400, 40), col: GRIS, al: 'center' });
      const x0 = 70, x1 = 950, base = 1000, alto = 700;
      const maxV = Math.max(...saltos.map((s) => s.altura)) * 1.15;
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(x0, base, x1 - x0, 3);
      const n = saltos.length, hueco = (x1 - x0) / n, bw = Math.min(120, hueco * 0.66);
      saltos.forEach((s, i) => {
        const q = aparece(t, 0.4 + i * (3 / n), 0.4);
        if (q <= 0) return;
        const ex = explosivos.includes(s);
        const cx = x0 + hueco * (i + 0.5), h = (s.altura / maxV) * alto * q;
        rr(cx - bw / 2, base - h, bw, h, [10, 10, 0, 0]);
        ctx.fillStyle = ex ? AMAR : '#52525b';
        ctx.fill();
        if (ex || n <= 10) texto(`${Math.round(s.altura)}`, cx, base - h - 16, { f: F(800, ex ? 40 : 32), col: ex ? AMAR : GRIS, al: 'center', a: q });
        if (n <= 12 || (i + 1) % 5 === 0 || i === 0) texto(`${s.n}`, cx, base + 46, { f: F(500, 30), col: GRIS, al: 'center' });
      });
      texto('cm', x0, base - alto - 10, { f: F(500, 32), col: GRIS });
      const mejorEx = Math.max(...explosivos.map((s) => s.altura));
      texto(`Explosivos: hasta ${cmTxt(mejorEx)} · resto: ${cmTxt(media(normales.map((s) => s.altura)))} de media`, 480, 1110,
        { f: cabe('Explosivos: hasta 00 cm · resto: 00 cm de media', 700, 38, 900), col: BLANCO, al: 'center', a: aparece(t, 3.6) });
    });
    negro(a);
  };

  // Resumen con semáforo.
  const filas = [];
  if (contactoMedio != null) {
    const cMostrar = contactoBase ?? contactoMedio;
    filas.push({ nombre: conExplosivos ? 'Tiempo en el suelo (rebotes)' : 'Tiempo en el suelo (media)', valor: cMostrar.toFixed(2).replace('.', ','), unidad: 's', col: semaforo('contacto', cMostrar), ayuda: 'Salto reactivo: menos de 0,25 s' });
  }
  if (conExplosivos && explConContacto.length) {
    const mejor = explConContacto.reduce((a, b) => (b.rsi > a.rsi ? b : a));
    filas.push({ nombre: 'Saltos explosivos (RSI del mejor)', valor: mejor.rsi.toFixed(2).replace('.', ','), unidad: '', col: semaforo('rsi', mejor.rsi), ayuda: `Salto ${mejor.n}: ${cmTxt(mejor.altura)} con ${seg(mejor.contacto)} de apoyo · ideal 1,5 o más` });
  }
  if (!conExplosivos && contactoMedio != null) {
    filas.push({ nombre: 'Índice de reactividad (RSI)', valor: rsiMedio.toFixed(2).replace('.', ','), unidad: '', col: semaforo('rsi', rsiMedio), ayuda: 'Lo que subes respecto al tiempo en el suelo · ideal 1,5 o más' });
  }
  if (conExplosivos) {
    filas.push({ nombre: 'Altura de los explosivos', valor: `${Math.round(Math.min(...explosivos.map((s) => s.altura)))}–${Math.round(Math.max(...explosivos.map((s) => s.altura)))}`, unidad: 'cm', col: null, ayuda: `${explosivos.length} explosivos · rebotes: ${cmTxt(media(normales.map((s) => s.altura)))} de media · ${resumen.n} saltos` });
  } else {
    filas.push({ nombre: 'Altura del salto (media)', valor: String(Math.round(resumen.media)), unidad: 'cm', col: null, ayuda: `Mejor salto: ${cmTxt(resumen.mejor)} · ${resumen.n} saltos` });
  }

  const resumenP = (t, a) => {
    ctx.fillStyle = FONDO;
    ctx.fillRect(0, 0, W, H);
    enTarjeta(() => {
      texto('RESUMEN', 480, 100, { f: F(800, 88), col: AMAR, al: 'center' });
      filas.forEach((f, i) => {
        const q = aparece(t, 0.6 + i * 0.6);
        if (q <= 0) return;
        const y = 220 + i * 260;
        ctx.save();
        ctx.globalAlpha = q;
        rr(0, y, 960, 230, 28); ctx.fillStyle = TARJ; ctx.fill();
        rr(0, y, 16, 230, 8); ctx.fillStyle = f.col || GRIS; ctx.fill();
        texto(f.nombre, 50, y + 60, { f: F(600, 40) });
        texto(f.valor, 50, y + 160, { f: F(800, 92) });
        if (f.unidad) {
          ctx.font = F(800, 92);
          texto(f.unidad, 50 + ctx.measureText(f.valor).width + 20, y + 160, { f: F(400, 40), col: GRIS });
        }
        if (f.col) {
          const et = NOMBRE_SEMAFORO[f.col];
          ctx.font = F(700, 36);
          const we = ctx.measureText(et).width + 44;
          rr(910 - we, y + 105, we, 60, 30); ctx.fillStyle = f.col; ctx.fill();
          texto(et, 910 - we / 2, y + 147, { f: F(700, 36), col: FONDO, al: 'center' });
        }
        texto(f.ayuda, 50, y + 208, { f: cabe(f.ayuda, 400, 30, 860), col: GRIS });
        ctx.restore();
      });
      texto('Valores orientativos (± 1 fotograma).', 480, 220 + filas.length * 260 + 40, { f: F(400, 30), col: GRIS, al: 'center', a: aparece(t, 3) });
    });
    negro(a);
  };

  // Conclusión: lo bueno primero, luego lo que hay que mejorar.
  const conclusiones = [];
  const bien = (s1, s2) => conclusiones.push({ ok: true, s1, s2 });
  const mejorar = (s1, s2) => conclusiones.push({ ok: false, s1, s2 });
  const cRef = contactoBase ?? contactoMedio;
  // Explosivos: ¿salen todos igual? (el más bajo frente al primero)
  const altEx = explosivos.map((s) => s.altura);
  const exIrregular = conExplosivos && Math.min(...altEx) < altEx[0] * 0.8;
  if (conExplosivos) {
    const mejor = explosivos.reduce((a, b) => (b.altura > a.altura ? b : a));
    bien('Muy explosivo', `Mejor salto: ${cmTxt(mejor.altura)}${mejor.contacto ? ` con solo ${seg(mejor.contacto)} de apoyo` : ''}`);
  } else if (resumen.media >= 30) bien('Buena altura de salto', `${cmTxt(resumen.media)} de media: la fuerza está ahí`);
  if (contactoMedio != null) {
    if (cRef <= OBJETIVO_CONTACTO) bien('Apoyo corto y reactivo', `${seg(cRef)} en el suelo${conExplosivos ? ' en los rebotes' : ''}: como un muelle`);
    else {
      mejorar('Demasiado tiempo en el suelo', `${seg(contactoMedio)} de media; buscamos menos de 0,25 s`);
      if (contactoMedio > RANGOS.contacto.regular) mejorar('Amortiguamos demasiado', 'Bajamos mucho y la energía de la caída se pierde');
      mejorar('Debe ser un movimiento reactivo', 'Tocar y salir: el suelo quema');
    }
    if (seAlarga && !conExplosivos) mejorar('El apoyo se alarga en cada salto', 'Perdemos intención según avanza la serie');
  }
  if (exIrregular) mejorar('No todos los explosivos salen igual', `De ${cmTxt(altEx[0])} a ${cmTxt(Math.min(...altEx))}: misma intención en todos`);
  if (titulo === 'POGOS') mejorar('Rebote desde el tobillo', 'Rodilla casi estirada; el talón solo roza el suelo');
  conclusiones.sort((a, b) => Number(b.ok) - Number(a.ok));

  const listaIconos = (titulo1, titulo2, items, t, numerada) => {
    texto(titulo1, 480, titulo2 ? 100 : 110, { f: F(800, titulo2 ? 76 : 88), col: AMAR, al: 'center' });
    if (titulo2) texto(titulo2, 480, 190, { f: F(800, 76), col: AMAR, al: 'center' });
    const y0 = titulo2 ? 280 : 230;
    const alto = Math.min(215, (1180 - y0) / Math.max(1, items.length));
    items.forEach((c, i) => {
      const q = aparece(t, 0.6 + i * 0.8);
      if (q <= 0) return;
      const y = y0 + i * alto;
      ctx.save();
      ctx.globalAlpha = q;
      punto([60, y + 50], numerada || c.ok ? AMAR : NARANJA, 52);
      if (numerada) texto(String(i + 1), 60, y + 68, { f: F(800, 50), col: FONDO, al: 'center' });
      else {
        ctx.strokeStyle = FONDO;
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        if (c.ok) { ctx.moveTo(38, y + 52); ctx.lineTo(54, y + 68); ctx.lineTo(84, y + 32); }
        else { ctx.moveTo(36, y + 50); ctx.lineTo(82, y + 50); ctx.moveTo(64, y + 32); ctx.lineTo(84, y + 50); ctx.lineTo(64, y + 68); }
        ctx.stroke();
      }
      texto(c.s1, 140, y + 42, { f: cabe(c.s1, 700, 44, 800) });
      texto(c.s2, 140, y + 96, { f: cabe(c.s2, 400, 33, 800), col: GRIS });
      ctx.restore();
    });
  };
  const conclusion = (t, a) => {
    ctx.fillStyle = FONDO;
    ctx.fillRect(0, 0, W, H);
    enTarjeta(() => listaIconos('CONCLUSIÓN', null, conclusiones, t, false));
    negro(a);
  };

  // Plan en primera persona del plural (le habla el entrenador).
  const plan = [];
  if (contactoMedio != null && contactoMedio > OBJETIVO_CONTACTO) {
    plan.push({ s1: 'Caeremos de puntas, como un muelle', s2: 'Piernas firmes y poca flexión: tocar y salir' });
    plan.push({ s1: 'Empezaremos con un cajón más bajo', s2: 'Primero un apoyo corto; después, más altura' });
    plan.push({ s1: 'Haremos pogos y saltos seguidos', s2: 'Rebotar en el sitio sin bajar, con el tobillo firme' });
  } else if (contactoMedio != null) {
    plan.push({ s1: 'Mantendremos el trabajo reactivo', s2: 'Apoyos cortos: esto ya lo hacemos bien' });
    if (titulo === 'POGOS') plan.push({ s1: 'Pogos con la rodilla casi estirada', s2: 'Que el rebote salga del tobillo, como un muelle' });
    if (exIrregular) plan.push({ s1: 'Máxima intención en cada explosivo', s2: 'Que el último salga como el primero' });
    if (hayCaida) plan.push({ s1: 'Subiremos poco a poco la altura del cajón', s2: 'Siempre que el apoyo siga siendo corto' });
  } else {
    plan.push({ s1: 'Seguiremos midiendo tu salto', s2: 'Siempre igual: mismo salto, hora y calentamiento' });
  }
  plan.push({ s1: 'Lo revisaremos en 4–6 semanas', s2: 'Repetiremos el vídeo, en cámara lenta y con el móvil apoyado' });
  const mejora = (t, a) => {
    ctx.fillStyle = FONDO;
    ctx.fillRect(0, 0, W, H);
    enTarjeta(() => listaIconos('CÓMO LO VAMOS', 'A MEJORAR', plan, t, true));
    negro(a);
  };

  // ---------- Codificador ----------
  const { config, mux } = await elegirCodecVideo(W, H);
  if (mux !== 'avc') avisos.push('Este navegador no tiene H.264: el vídeo se ha creado en VP9 y puede no abrirse en el iPhone.');
  const destino = new ArrayBufferTarget();
  const muxer = new Muxer({
    target: destino,
    video: { codec: mux, width: W, height: H, frameRate: FPS },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });
  let errorCod = null;
  const cod = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { errorCod = e; } });
  cod.configure(config);

  const nPortada = Math.round(D_PORTADA * FPS);
  const nGrafica = conContacto.length ? Math.round(D_GRAFICA * FPS) : 0;
  const nAltura = conExplosivos ? Math.round(D_GRAFICA * FPS) : 0;
  const nResumen = Math.round(D_RESUMEN * FPS);
  const nConclusion = conclusiones.length ? Math.round(D_CONCLUSION * FPS) : 0;
  const nMejora = Math.round(D_MEJORA * FPS);
  const total = nPortada + nSalto + nPausaFinal + nGrafica + nAltura + nResumen + nConclusion + nMejora;
  let n = 0;
  const codificar = async () => {
    if (errorCod) throw errorCod;
    if (cancelado?.()) throw new DOMException('Cancelado', 'AbortError');
    while (cod.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 2));
    const fr = new VideoFrame(cv, { timestamp: Math.round((n * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
    cod.encode(fr, { keyFrame: n % (FPS * 2) === 0 });
    fr.close();
    n++;
    if (n % 10 === 0) alProgresar?.(n / total);
  };

  const imagenes = [];
  const captura = async (t) => {
    await buscar(video, centroFotograma(t, fps, duracion));
    const img = await createImageBitmap(video);
    imagenes.push(img);
    return img;
  };
  try {
    const imgPortada = await captura(tCaida ?? ejemplo.despegue);
    for (let i = 0; i < nPortada; i++) { portada(i / FPS, imgPortada); negro(entraYSale(i / FPS, D_PORTADA)); await codificar(); }

    // El salto a cámara lenta con el cronómetro.
    let ultimoT = -1;
    for (let i = 0; i < nSalto; i++) {
      const t = Math.min(tFin, tIni + i * paso);
      const tf = centroFotograma(t, fps, duracion);
      if (tf !== ultimoT) { await buscar(video, tf); ultimoT = tf; }
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(video, ox, oy, vw * esc, vh * esc);
      cronometro(t);
      chip(`Cámara lenta ×${lentitud}`, 40, vertical ? 250 : 140, { tam: 32, col: GRIS });
      negro(aparece(i, 0, 8));
      await codificar();
    }
    // Pausa con el resultado del salto.
    const imgFin = await captura(tFin);
    for (let i = 0; i < nPausaFinal; i++) {
      fondo(imgFin, 0.25);
      cronometro(tFin);
      negro(1 - aparece(i, nPausaFinal - 8, 8));
      await codificar();
    }
    for (let i = 0; i < nGrafica; i++) { grafica(i / FPS, entraYSale(i / FPS, D_GRAFICA)); await codificar(); }
    for (let i = 0; i < nAltura; i++) { graficaAltura(i / FPS, entraYSale(i / FPS, D_GRAFICA)); await codificar(); }
    for (let i = 0; i < nResumen; i++) { resumenP(i / FPS, entraYSale(i / FPS, D_RESUMEN)); await codificar(); }
    for (let i = 0; i < nConclusion; i++) { conclusion(i / FPS, entraYSale(i / FPS, D_CONCLUSION)); await codificar(); }
    for (let i = 0; i < nMejora; i++) { mejora(i / FPS, entraYSale(i / FPS, D_MEJORA)); await codificar(); }

    await cod.flush();
    muxer.finalize();
    alProgresar?.(1);
    return { blob: new Blob([destino.buffer], { type: 'video/mp4' }), avisos };
  } finally {
    if (cod.state !== 'closed') cod.close();
    imagenes.forEach((im) => im.close?.());
    video.removeAttribute('src');
    video.load();
  }
}
