// Vídeo de conclusión (fuerza): la serie con la trayectoria y la velocidad de cada repetición,
// la cuenta de la pérdida de velocidad y el nivel de esfuerzo con un RIR aproximado.
// Pensado para enseñárselo al cliente. Se crea en el navegador con WebCodecs, igual que el vídeo anotado.

import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { videoAuxiliar, buscar, centroFotograma, elegirCodecVideo } from './exportar.js';
import { analizarBarra, trayectoriaDe, nivelEsfuerzo, NIVELES_ESFUERZO, BARRA_VACIA, direccionDe } from './barra.js';

const FPS = 30;
const AZUL = '#2563eb', TEXTO = '#1f2328', TENUE = '#6b7280', AMAR = '#facc15', ROJO = '#ef4444';
const F = (peso, tam) => `${peso} ${tam}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const suave = (x) => { x = cl(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const aparece = (t, t0, d = 0.5) => suave((t - t0) / d);
const entraYSale = (t, t0, t1, d = 0.4) => Math.min(aparece(t, t0, d), 1 - aparece(t, t1 - d, d));
const coma = (v, d = 2) => v.toFixed(d).replace('.', ',');

// Duración de cada parte (segundos del vídeo final)
const D_PORTADA = 3.2, D_FINAL_SERIE = 0.8, D_CUENTA = 8.5, D_NIVEL = 9, D_CONCLUSION = 10;

/** ¿Se puede crear el vídeo de conclusión con este análisis? Devuelve null si sí, o el motivo si no. */
export function motivoSinConclusion(doc) {
  const a = analizarBarra(doc);
  if (!a) return 'Primero sigue la barra (pestaña «Barra»).';
  if (a.incluidas < 2) return 'Hacen falta al menos 2 repeticiones contadas para calcular la pérdida de velocidad.';
  return null;
}

/**
 * Crea el MP4 de conclusión.
 * opciones: { url, doc, fps, ejercicio, cliente, fecha, alProgresar(fraccion), cancelado() }
 * Devuelve { blob, avisos }.
 */
export async function crearVideoConclusion({ url, doc, fps, ejercicio, cliente, fecha, alProgresar, cancelado }) {
  const avisos = [];
  const datos = analizarBarra(doc);
  const reps = datos.reps.filter((r) => r.incluida);
  const tr = trayectoriaDe(doc.anotaciones);
  const factor = { ...BARRA_VACIA, ...(doc.barra || {}) }.factorLento || 1; // cámara lenta
  const conUnidad = !!datos.unidad;
  const dir = direccionDe(doc.barra);
  const vertical0 = dir.valor === 'arriba'; // textos de «subida» solo cuando el esfuerzo es hacia arriba
  const v1 = datos.ref.vMedia; // la repetición más rápida: referencia de la pérdida
  const nRef = datos.ref.n;
  const ultima = reps[reps.length - 1];
  const perdida = Math.round(datos.perdida);
  const nivel = nivelEsfuerzo(datos.perdida);
  // Etiqueta de cada velocidad: en m/s si se midió el disco, si no en % de la repetición más rápida.
  const etiquetaV = (v) => (conUnidad ? coma(v) : `${Math.round((v / v1) * 100)}`);
  const etiquetaVLarga = (v) => (conUnidad ? `${coma(v)} m/s` : `${Math.round((v / v1) * 100)} %`);
  if (!conUnidad) avisos.push('No se midió el disco: las velocidades salen en % de la repetición más rápida (la pérdida es igual de exacta).');

  const video = await videoAuxiliar(url);
  const vw = video.videoWidth, vh = video.videoHeight, duracion = video.duration;

  // Tramo de la serie: un poco antes de la 1.ª subida y un poco después de la última.
  // En cámara lenta se reproduce a velocidad real (si no, el vídeo sería muy largo).
  const tIni = Math.max(0, reps[0].inicio - 2 * factor);
  const tFin = Math.min(duracion - 0.01, ultima.fin + 1 * factor);
  const paso = factor / FPS; // segundos de vídeo por fotograma de salida
  const nSerie = Math.max(1, Math.ceil((tFin - tIni) / paso));

  // Formato de salida según el vídeo: vertical 1080×1920 u horizontal 1920×1080.
  const vertical = vh >= vw;
  const W = vertical ? 1080 : 1920, H = vertical ? 1920 : 1080;
  // El vídeo llena el lienzo (recortando un poco si la proporción no coincide).
  const esc = Math.max(W / vw, H / vh), ox = (W - vw * esc) / 2, oy = (H - vh * esc) / 2;

  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { alpha: false });

  // ---------- Utilidades de dibujo ----------
  const texto = (s, x, y, { f = F(600, 48), col = TEXTO, al = 'left', a = 1, bl = 'alphabetic', sombra = false } = {}) => {
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.font = f;
    ctx.fillStyle = col;
    ctx.textAlign = al;
    ctx.textBaseline = bl;
    if (sombra) { ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 18; }
    ctx.fillText(s, x, y);
    ctx.restore();
  };
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  const tarjeta = (x, y, w, h, a = 1) => {
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.shadowColor = 'rgba(0,0,0,.25)';
    ctx.shadowBlur = 30;
    rr(x, y, w, h, 36);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.restore();
  };
  const fondo = (img, oscuro = 0) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, ox, oy, vw * esc, vh * esc);
    if (oscuro > 0) { ctx.fillStyle = `rgba(15,17,21,${oscuro})`; ctx.fillRect(0, 0, W, H); }
  };
  // Trayectoria de la última repetición (los ~2 s anteriores) con la cruz en la posición actual.
  const trayectoria = (tv, a = 1) => {
    if (!tr) return;
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.strokeStyle = AMAR;
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    let ult = null;
    for (let i = 0; i < tr.tiempos.length && tr.tiempos[i] <= tv; i++) {
      if (tr.tiempos[i] < tIni || tr.tiempos[i] < tv - 2.2 * factor) continue;
      const X = ox + tr.puntos[i][0] * esc, Y = oy + tr.puntos[i][1] * esc;
      if (ult) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
      ult = [X, Y];
    }
    ctx.stroke();
    if (ult) {
      ctx.strokeStyle = ROJO;
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(ult[0], ult[1], 30, 0, 7); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ult[0] - 46, ult[1]); ctx.lineTo(ult[0] + 46, ult[1]);
      ctx.moveTo(ult[0], ult[1] - 46); ctx.lineTo(ult[0], ult[1] + 46);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Panel con las barras de velocidad. Se dibuja en un espacio de 960×480 y se coloca:
  // arriba del todo en vertical (para no tapar al atleta) y arriba a la derecha en horizontal.
  // Se elige la posición que menos tapa la trayectoria de la serie (por ejemplo, abajo si el disco está arriba).
  const panelK = vertical ? 1 : 0.72;
  const pw = 960 * panelK, ph = 480 * panelK;
  const enSerie = tr ? tr.puntos.filter((_, i) => tr.tiempos[i] >= tIni && tr.tiempos[i] <= tFin).map((q) => [ox + q[0] * esc, oy + q[1] * esc]) : [];
  const caja = enSerie.length
    ? { x0: Math.min(...enSerie.map((q) => q[0])) - 60, x1: Math.max(...enSerie.map((q) => q[0])) + 60, y0: Math.min(...enSerie.map((q) => q[1])) - 60, y1: Math.max(...enSerie.map((q) => q[1])) + 60 }
    : null;
  const solape = ([x, y]) => (caja ? Math.max(0, Math.min(x + pw, caja.x1) - Math.max(x, caja.x0)) * Math.max(0, Math.min(y + ph, caja.y1) - Math.max(y, caja.y0)) : 0);
  const posiciones = vertical
    ? [[60, 190], [60, H - ph - 250]]
    : [[W - 50 - pw, 50], [50, 50], [W - 50 - pw, H - ph - 50], [50, H - ph - 50]];
  const [panelX, panelY] = posiciones.reduce((mejor, q) => (solape(q) < solape(mejor) ? q : mejor));
  const panelDerecha = panelX > W / 2 - pw / 2;
  const vMax = Math.max(...reps.map((r) => r.vMedia));
  const panel = (tv) => {
    ctx.save();
    ctx.translate(panelX, panelY);
    ctx.scale(panelK, panelK);
    const w = 960, h = 480;
    tarjeta(0, 0, w, h);
    texto(`Velocidad de cada ${vertical0 ? 'subida' : 'repetición'} ${conUnidad ? '(m/s)' : '(% de la mejor)'}`, 50, 80, { f: F(700, 44) });
    const N = reps.length, base = h - 90, escV = 215 / vMax;
    const hueco = N > 8 ? 14 : 30, bw = Math.min(120, (w - 100 - hueco * (N - 1)) / N), gx = (w - (N * bw + (N - 1) * hueco)) / 2;
    const tamNum = Math.min(38, bw * 0.38);
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(40, base); ctx.lineTo(w - 40, base); ctx.stroke();
    reps.forEach((r, i) => {
      const q = tv < r.inicio ? 0 : tv < r.fin ? (tv - r.inicio) / (r.fin - r.inicio) : 1;
      const bx = gx + i * (bw + hueco);
      texto(`${i + 1}.ª`, bx + bw / 2, base + 56, { f: F(600, Math.min(34, tamNum)), col: TENUE, al: 'center' });
      if (q <= 0) return;
      const hh = r.vMedia * escV * q;
      ctx.fillStyle = r.perdida != null && r.perdida >= 40 ? ROJO : AZUL;
      rr(bx, base - hh, bw, hh, [12, 12, 0, 0]);
      ctx.fill();
      if (q >= 1) {
        const qa = cl((tv - r.fin) / (0.3 * factor));
        texto(etiquetaV(r.vMedia), bx + bw / 2, base - hh - 20, { f: F(800, tamNum), al: 'center', a: qa });
        if (r.perdida != null && r.n > nRef) {
          const p = Math.round(r.perdida);
          const s = p > 0 ? `−${p}%` : p < 0 ? `+${-p}%` : '0%';
          texto(s, bx + bw / 2, base - hh / 2 + 12, { f: F(800, tamNum * 0.85), col: '#fff', al: 'center', a: qa });
        }
      }
    });
    ctx.restore();
  };
  const chip = (s) => {
    ctx.save();
    ctx.font = F(700, 46);
    const w = ctx.measureText(s).width + 70;
    const cx = vertical ? W / 2 : panelDerecha ? (panelX - 30) / 2 + 30 : (panelX + pw + W) / 2;
    rr(cx - w / 2, vertical ? 70 : 60, w, 90, 45);
    ctx.fillStyle = 'rgba(17,24,39,.85)';
    ctx.fill();
    texto(s, cx, (vertical ? 70 : 60) + 62, { f: F(700, 46), col: '#fff', al: 'center' });
    ctx.restore();
  };
  const mensaje = (tv) => {
    if (tv < reps[0].inicio - 0.6 * factor) return vertical0 ? 'La app sigue el centro del disco' : 'La app sigue el punto marcado';
    if (tv >= ultima.fin + 0.6 * factor) return perdida < 15 ? 'La velocidad apenas cae' : (vertical0 ? 'Cada subida, más lenta' : 'Cada repetición, más lenta');
    let m = null;
    reps.forEach((r, i) => {
      if (tv >= r.inicio - 0.6 * factor && tv < r.inicio) m = `Rep. ${i + 1}: ${dir.excentrica}`;
      if (tv >= r.inicio && tv < r.fin) m = `Rep. ${i + 1}: ${dir.concentrica}`;
      if (tv >= r.fin && tv < r.fin + 0.6 * factor) m = `Rep. ${i + 1}: ${etiquetaVLarga(r.vMedia)}`;
    });
    return m;
  };

  // Tarjetas grandes: se dibujan en un espacio de 960×1220 centrado (más pequeño en horizontal).
  const tarjetaK = Math.min(1, (H - 80) / 1260);
  const enTarjeta = (dibujo) => {
    ctx.save();
    ctx.translate(W / 2 - 480 * tarjetaK, H / 2 - 610 * tarjetaK);
    ctx.scale(tarjetaK, tarjetaK);
    dibujo();
    ctx.restore();
  };
  const C = 480; // centro horizontal de la tarjeta

  const portada = (t, img) => {
    fondo(img, 0.55);
    const cy = H / 2;
    texto('PÉRDIDA DE', W / 2, cy - 200, { f: F(900, 120), col: '#fff', al: 'center', a: aparece(t, 0.1), sombra: true });
    texto('VELOCIDAD', W / 2, cy - 70, { f: F(900, 120), col: AMAR, al: 'center', a: aparece(t, 0.3), sombra: true });
    texto('¿Cuántas repeticiones te quedaban?', W / 2, cy + 40, { f: F(600, 50), col: '#fff', al: 'center', a: aparece(t, 0.9), sombra: true });
    const sub = ejercicio ? `Tu serie de ${ejercicio.trim().toLowerCase()}` : 'Tu serie';
    texto(sub, W / 2, cy + 120, { f: F(500, 42), col: '#e5e7eb', al: 'center', a: aparece(t, 1.4), sombra: true });
    const pie = [cliente, fecha && fecha.split('-').reverse().join('/')].filter(Boolean).join(' · ');
    if (pie) texto(pie, W / 2, cy + 190, { f: F(500, 34), col: '#d1d5db', al: 'center', a: aparece(t, 1.6), sombra: true });
  };

  const cuenta = (t, a) => enTarjeta(() => {
    tarjeta(0, 0, 960, 1200, a);
    ctx.save();
    ctx.globalAlpha *= a;
    texto('La cuenta', C, 120, { f: F(800, 64), al: 'center' });
    const fila = (s1, s2, y, t0) => {
      const q = aparece(t, t0);
      texto(s1, 90, y, { f: F(600, 48), col: TENUE, a: q });
      texto(s2, 870, y, { f: F(800, 64), col: AZUL, al: 'right', a: q });
    };
    fila(`Más rápida (${nRef}.ª)`, etiquetaVLarga(v1), 270, 0.6);
    fila(`Última (${reps.length}.ª)`, etiquetaVLarga(ultima.vMedia), 380, 1.4);
    const a1 = conUnidad ? coma(v1) : '100', a2 = conUnidad ? coma(ultima.vMedia) : String(Math.round((ultima.vMedia / v1) * 100));
    texto(`(${a1} − ${a2}) ÷ ${a1}`, C, 570, { f: F(700, 60), al: 'center', a: aparece(t, 3) });
    const q = aparece(t, 4.8, 0.7);
    if (q > 0) {
      ctx.save();
      ctx.translate(C, 790);
      const s = 0.7 + 0.3 * q;
      ctx.scale(s, s);
      texto(`${perdida} %`, 0, 0, { f: F(900, 190), col: nivel.color, al: 'center', bl: 'middle', a: q });
      ctx.restore();
    }
    texto('de pérdida de velocidad', C, 960, { f: F(600, 50), col: TENUE, al: 'center', a: aparece(t, 5.4) });
    texto('(la app usa los valores sin redondear)', C, 1050, { f: F(400, 36), col: TENUE, al: 'center', a: aparece(t, 5.8) * 0.9 });
    ctx.restore();
  });

  const significado = (t, a) => enTarjeta(() => {
    tarjeta(0, 0, 960, 1220, a);
    ctx.save();
    ctx.globalAlpha *= a;
    texto('¿Qué significa?', C, 120, { f: F(800, 64), al: 'center' });
    NIVELES_ESFUERZO.forEach((n, i) => {
      const y = 210 + i * 170, q = aparece(t, 0.5 + i * 0.4);
      const activa = n === nivel && t > 2.6;
      ctx.save();
      ctx.globalAlpha *= q;
      rr(70, y, 820, 140, 28);
      ctx.fillStyle = activa ? n.color : '#f3f4f6';
      ctx.fill();
      ctx.fillStyle = n.color;
      rr(70, y, 26, 140, [28, 0, 0, 28]);
      ctx.fill();
      texto(n.rango, 130, y + 88, { f: F(800, 38), col: activa ? '#fff' : TEXTO });
      texto(activa ? `${n.nombre} · ${perdida} %` : n.nombre, 860, y + 60, { f: F(activa ? 700 : 500, activa ? 32 : 36), col: activa ? '#fff' : TENUE, al: 'right' });
      texto(n.rir, 860, y + 114, { f: F(800, 42), col: activa ? '#fff' : TEXTO, al: 'right' });
      ctx.restore();
    });
    texto('RIR = repeticiones que quedaban en reserva', C, 960, { f: F(500, 36), col: TENUE, al: 'center', a: aparece(t, 3.2) });
    texto('Orientativo: depende del ejercicio y la persona', C, 1012, { f: F(500, 36), col: TENUE, al: 'center', a: aparece(t, 3.2) });
    texto(`Esta serie: ${reps.length} reps · ${nivel.rir}`, C, 1120, { f: F(700, 48), al: 'center', a: aparece(t, 4) });
    ctx.restore();
  });

  // Conclusión: la importancia de empujar a la máxima velocidad desde la primera repetición.
  // Si la más rápida no fue la 1.ª, se dice cuánto más lenta salió la 1.ª.
  const lentaAlInicio = nRef > 1 ? Math.round((1 - reps[0].vMedia / v1) * 100) : 0;
  const puntosConclusion = [
    { s1: 'Máxima velocidad desde la 1.ª', s2: ['Cada repetición, lo más rápido posible,', 'también la primera'] },
    lentaAlInicio >= 5
      ? { s1: `Hoy la más rápida fue la ${nRef}.ª`, s2: [`La 1.ª salió un ${lentaAlInicio} % más lenta:`, 'ahí había velocidad que no aprovechamos'] }
      : { s1: 'Hoy arrancaste fuerte', s2: ['La 1.ª ya fue de las más rápidas: así se hace'] },
    { s1: '¿Por qué importa?', s2: ['Más velocidad = más estímulo de fuerza', 'y una medida del cansancio más fiable'] },
    { s1: `Esta serie: ${nivel.rir}`, s2: [`${perdida} % de pérdida de velocidad`] },
  ];
  const ajusta = (txt, peso, tam, max) => {
    ctx.font = F(peso, tam);
    const w = ctx.measureText(txt).width;
    return w <= max ? F(peso, tam) : F(peso, Math.floor((tam * max) / w));
  };
  const conclusionFinal = (t, a) => enTarjeta(() => {
    tarjeta(0, 0, 960, 1220, a);
    ctx.save();
    ctx.globalAlpha *= a;
    texto('Conclusión', C, 120, { f: F(800, 64), al: 'center' });
    puntosConclusion.forEach((c, i) => {
      const y = 230 + i * 245, q = aparece(t, 0.6 + i * 0.9);
      ctx.save();
      ctx.globalAlpha *= q;
      ctx.fillStyle = i === 0 ? AZUL : '#e5e7eb';
      ctx.beginPath(); ctx.arc(110, y + 30, 36, 0, 7); ctx.fill();
      texto(String(i + 1), 110, y + 46, { f: F(800, 44), col: i === 0 ? '#fff' : TEXTO, al: 'center' });
      texto(c.s1, 170, y + 46, { f: ajusta(c.s1, 800, 46, 730) });
      c.s2.forEach((l, k) => texto(l, 170, y + 100 + k * 46, { f: ajusta(l, 500, 36, 730), col: TENUE }));
      ctx.restore();
    });
    ctx.restore();
  });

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

  const nPortada = Math.round(D_PORTADA * FPS), nFinal = Math.round(D_FINAL_SERIE * FPS);
  const nCuenta = Math.round(D_CUENTA * FPS), nNivel = Math.round(D_NIVEL * FPS);
  const nConclusion = Math.round(D_CONCLUSION * FPS);
  const total = nPortada + nSerie + nFinal + nCuenta + nNivel + nConclusion;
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

  let imgIni = null, imgFin = null;
  try {
    // Portada sobre el primer fotograma de la serie.
    await buscar(video, centroFotograma(tIni, fps, duracion));
    imgIni = await createImageBitmap(video);
    for (let i = 0; i < nPortada; i++) { portada(i / FPS, imgIni); await codificar(); }

    // La serie, con la trayectoria y las barras de velocidad.
    let ultimoT = -1;
    for (let i = 0; i < nSerie; i++) {
      const tv = Math.min(tFin, tIni + i * paso);
      const tf = centroFotograma(tv, fps, duracion);
      if (tf !== ultimoT) { await buscar(video, tf); ultimoT = tf; }
      fondo(video);
      trayectoria(tv);
      panel(tv);
      const m = mensaje(tv);
      if (m) chip(m);
      await codificar();
    }

    // Un instante quieto al final de la serie y, de fondo para las tarjetas, el último fotograma oscurecido.
    imgFin = await createImageBitmap(video);
    for (let i = 0; i < nFinal; i++) {
      fondo(imgFin);
      trayectoria(tFin);
      panel(tFin);
      chip(mensaje(tFin));
      await codificar();
    }
    for (let i = 0; i < nCuenta; i++) {
      fondo(imgFin, 0.72);
      trayectoria(tFin, 0.35);
      cuenta(i / FPS, entraYSale(i / FPS, 0, D_CUENTA));
      await codificar();
    }
    for (let i = 0; i < nNivel; i++) {
      fondo(imgFin, 0.72);
      trayectoria(tFin, 0.35);
      significado(i / FPS, entraYSale(i / FPS, 0, D_NIVEL));
      await codificar();
    }
    for (let i = 0; i < nConclusion; i++) {
      fondo(imgFin, 0.72);
      trayectoria(tFin, 0.35);
      conclusionFinal(i / FPS, Math.min(aparece(i / FPS, 0, 0.4), 1));
      await codificar();
    }
    await cod.flush();
    muxer.finalize();
    alProgresar?.(1);
    return { blob: new Blob([destino.buffer], { type: 'video/mp4' }), avisos };
  } finally {
    if (cod.state !== 'closed') cod.close();
    imgIni?.close?.();
    imgFin?.close?.();
    video.removeAttribute('src');
    video.load();
  }
}
