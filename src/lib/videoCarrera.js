// Vídeo de conclusión de CARRERA (vista lateral) para enseñárselo al cliente:
// portada, la carrera a cámara lenta con los apoyos marcados, dos apoyos congelados con las líneas
// (pie respecto a la cadera, tibia y rodilla), un resumen con semáforo y la conclusión.
// Usa lo que tú has marcado en la app: los contactos (pestaña «Carrera») y las medidas de overstriding,
// tibia y rodilla en el contacto (a mano con las plantillas o con «Medir en todos los contactos»).
// Si corriges un punto con «Mover», el vídeo usa tu corrección.

import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { videoAuxiliar, buscar, centroFotograma, elegirCodecVideo } from './exportar.js';
import { medidaOverstride, inclinacionVertical, anguloTresPuntos } from './draw.js';
import { calcularCarrera } from './carrera.js';

const FPS = 30;
const FONDO = '#111111', TARJ = '#1e1e1e', BLANCO = '#ffffff', GRIS = '#a1a1aa';
const AMAR = '#ffd400', ROJO = '#e5484d', VERDE = '#30a46c', NARANJA = '#f5a524';
const F = (peso, tam) => `${peso} ${tam}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const aparece = (t, t0, d = 0.4) => cl((t - t0) / d);
const entraYSale = (t, dur, d = 0.3) => Math.min(aparece(t, 0, d), 1 - aparece(t, dur - d, d));
const mediana = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// Duraciones (segundos del vídeo final)
const D_PORTADA = 3.2, D_APOYO = 5.5, D_RESUMEN = 9, D_CONCLUSION = 9, D_MEJORA = 11;

// Rangos orientativos del semáforo (verde / naranja / rojo)
export const RANGOS_CARRERA = {
  cadencia: { bien: 165, regular: 150, mayorEsMejor: true },
  overstride: { bien: 10, regular: 25 },
  tibia: { bien: 6, regular: 12 },
  rodilla: { bien: 15, regular: 8, mayorEsMejor: true },
};
const NOMBRE_SEMAFORO = { [VERDE]: 'Bien', [NARANJA]: 'Mejorable', [ROJO]: 'A trabajar' };
function semaforo(id, v) {
  const r = RANGOS_CARRERA[id];
  if (r.mayorEsMejor) return v >= r.bien ? VERDE : v >= r.regular ? NARANJA : ROJO;
  return v <= r.bien ? VERDE : v <= r.regular ? NARANJA : ROJO;
}

/** Valor de cada medida de una anotación (o null). Rodilla: grados de FLEXIÓN (0 = pierna recta). */
function valorDe(a) {
  if (a.plantilla === 'overstride') return medidaOverstride(a)?.pct ?? null;
  if (a.plantilla === 'tibia' && a.puntos.length >= 2) return inclinacionVertical(a.puntos[0], a.puntos[a.puntos.length - 1]);
  if (a.plantilla === 'rodillaContacto' && a.puntos.length === 3) return 180 - anguloTresPuntos(...a.puntos);
  return null;
}
const CLAVE = { overstride: 'overstride', tibia: 'tibia', rodillaContacto: 'rodilla' };

/**
 * Junta las medidas por apoyo (las que están en el mismo instante) y calcula los resúmenes.
 * Devuelve { apoyos: [{ t, lado, overstride?, tibia?, rodilla? }], medianas, porLado, cadencia, contactos }.
 */
export function datosConclusionCarrera(doc) {
  const contactos = (doc.carrera?.eventos || []).filter((e) => e.tipo === 'contacto').sort((a, b) => a.t - b.t);
  const apoyos = [];
  for (const a of doc.anotaciones || []) {
    const clave = CLAVE[a.plantilla];
    if (!clave) continue;
    const v = valorDe(a);
    if (v == null || !Number.isFinite(v)) continue;
    let ap = apoyos.find((x) => Math.abs(x.t - a.inicio) < 0.03);
    if (!ap) {
      const c = contactos.find((e) => Math.abs(e.t - a.inicio) < 0.03);
      ap = { t: a.inicio, lado: a.lado || c?.lado || null };
      apoyos.push(ap);
    }
    if (!ap.lado && a.lado) ap.lado = a.lado;
    ap[clave] = { valor: v, puntos: a.puntos };
  }
  apoyos.sort((a, b) => a.t - b.t);
  const medianas = {}, porLado = {};
  for (const k of ['overstride', 'tibia', 'rodilla']) {
    const vs = apoyos.filter((x) => x[k]).map((x) => x[k].valor);
    medianas[k] = mediana(vs);
    porLado[k] = {
      izq: mediana(apoyos.filter((x) => x[k] && x.lado === 'izq').map((x) => x[k].valor)),
      dcha: mediana(apoyos.filter((x) => x[k] && x.lado === 'dcha').map((x) => x[k].valor)),
      n: { izq: apoyos.filter((x) => x[k] && x.lado === 'izq').length, dcha: apoyos.filter((x) => x[k] && x.lado === 'dcha').length },
    };
  }
  // Redondeada: así el resumen y la conclusión usan exactamente el mismo número.
  const c = doc.carrera ? calcularCarrera(doc.carrera).cadencia : null;
  const cadencia = c ? Math.round(c) : null;
  return { apoyos, medianas, porLado, cadencia, contactos };
}

/** ¿Se puede crear el vídeo de carrera? null si sí, o el motivo si no. */
export function motivoSinConclusionCarrera(doc) {
  if (doc.tipo !== 'carrera') return 'Solo para análisis de carrera.';
  if (doc.carrera?.vista !== 'lateral') return 'De momento solo está para la vista lateral.';
  const d = datosConclusionCarrera(doc);
  if (!d.apoyos.length) {
    return 'Mide antes overstriding, tibia y rodilla en los contactos (pestaña «Carrera» a mano, o «Esqueleto» → «Medir en todos los contactos»). Marca también los contactos para la cadencia.';
  }
  return null;
}

/** Diferencia entre piernas que merece comentarse (o null). */
function asimetria(d) {
  const o = d.porLado.overstride, t = d.porLado.tibia;
  if (o.n.izq >= 2 && o.n.dcha >= 2 && Math.abs(o.izq - o.dcha) >= 5) return { medida: 'overstride', masAdelante: o.izq > o.dcha ? 'izq' : 'dcha' };
  if (t.n.izq >= 2 && t.n.dcha >= 2 && Math.abs(t.izq - t.dcha) >= 4) return { medida: 'tibia', masAdelante: t.izq > t.dcha ? 'izq' : 'dcha' };
  return null;
}

/**
 * Crea el MP4.
 * opciones: { url, doc, fps, cliente, fecha, alProgresar(fraccion), cancelado() } → { blob, avisos }
 */
export async function crearVideoConclusionCarrera({ url, doc, fps, cliente, fecha, alProgresar, cancelado }) {
  const avisos = [];
  const d = datosConclusionCarrera(doc);
  const factor = doc.carrera?.factorLento || 1;
  const asim = asimetria(d);
  if (d.contactos.length < 2) avisos.push('No hay contactos marcados: el vídeo sale sin cadencia.');
  if (d.apoyos.length < 4) avisos.push(`Solo hay ${d.apoyos.length} ${d.apoyos.length === 1 ? 'apoyo medido' : 'apoyos medidos'}: con 6–8 el resumen es más fiable.`);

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
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  const chip = (s, x, y, { col = BLANCO, tam = 44, a = 1, al = 'left' } = {}) => {
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.font = F(700, tam);
    const w = ctx.measureText(s).width + tam * 0.9, h = tam * 1.75;
    const x0 = al === 'center' ? x - w / 2 : x;
    rr(x0, y, w, h, h * 0.3);
    ctx.fillStyle = 'rgba(0,0,0,.72)';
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
  const discontinua = (x0, y0, x1, y1, col, ancho, tramo = 18) => {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = ancho;
    ctx.setLineDash([tramo, tramo]);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.restore();
  };
  const linea = (p, q, col, ancho) => {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = ancho;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
    ctx.restore();
  };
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

  // ---------- Tramo de carrera que se reproduce ----------
  // Se enseña a cámara lenta (×4 como mucho) unos 3 s reales a partir del primer contacto.
  const lentitud = factor > 1 ? Math.min(factor, 4) : fps >= 50 ? 2 : 1;
  const marcas = d.contactos.length ? d.contactos.map((e) => e.t) : d.apoyos.map((a) => a.t);
  const tIni = Math.max(0, marcas[0] - 0.25 * factor);
  const tFin = Math.min(duracion - 0.01, Math.max(marcas[marcas.length - 1] + 0.35 * factor, tIni + 1.5 * factor), tIni + 3 * factor);
  const paso = factor / (lentitud * FPS);
  const nCarrera = Math.max(1, Math.ceil((tFin - tIni) / paso));
  const pasosHasta = (t) => d.contactos.filter((e) => e.t <= t + 1e-6).length;
  const talonDe = (ap) => ap?.overstride?.puntos.at(-1) || ap?.tibia?.puntos.at(-1) || ap?.rodilla?.puntos.at(-1) || null;

  const carrera = (t) => {
    fondo(video);
    for (const e of d.contactos) {
      const dt = (t - e.t) / factor; // segundos reales desde el contacto
      if (dt < 0 || dt > 0.12) continue;
      const q = 1 - dt / 0.12;
      const ap = d.apoyos.find((x) => Math.abs(x.t - e.t) < 0.03);
      const tal = talonDe(ap);
      if (tal) {
        const X = ox + tal[0] * esc, Y = oy + tal[1] * esc, r = 40 + (1 - q) * 50;
        ctx.save();
        ctx.globalAlpha = q;
        ctx.strokeStyle = AMAR;
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.ellipse(X, Y, r, r * 0.35, 0, 0, 7); ctx.stroke();
        ctx.restore();
      }
      chip(`Apoyo pie ${e.lado === 'izq' ? 'izquierdo' : 'derecho'}`, 50, 150, { col: AMAR, tam: 40, a: q });
    }
    chip(lentitud > 1 ? `CÁMARA LENTA ×${lentitud}` : 'VELOCIDAD REAL', 50, 60, { col: AMAR, tam: 34 });
    const yAbajo = H - (vertical ? 260 : 210);
    if (d.contactos.length) chip(`Apoyos: ${pasosHasta(t)}`, 50, yAbajo, { tam: 44 });
    if (d.cadencia) chip(`Cadencia ≈ ${Math.round(d.cadencia)} pasos/min`, 50, yAbajo + 100, { col: AMAR, tam: 44 });
  };

  // ---------- Apoyos congelados ----------
  // Se eligen hasta dos apoyos (uno de cada pie si se puede), con el mayor número de medidas
  // y el overstriding más cercano a la mediana de su pie.
  const elegidos = [];
  const numMedidas = (a) => ['overstride', 'tibia', 'rodilla'].filter((k) => a[k]).length;
  for (const lado of ['izq', 'dcha', null]) {
    if (elegidos.length >= 2) break;
    const cand = d.apoyos.filter((a) => a.lado === lado && !elegidos.includes(a));
    if (!cand.length) continue;
    const med = mediana(cand.filter((a) => a.overstride).map((a) => a.overstride.valor));
    cand.sort((a, b) => numMedidas(b) - numMedidas(a) || (med == null ? 0 : Math.abs((a.overstride?.valor ?? med) - med) - Math.abs((b.overstride?.valor ?? med) - med)));
    elegidos.push(cand[0]);
  }
  if (elegidos.length < 2) {
    const resto = d.apoyos.filter((a) => !elegidos.includes(a)).sort((a, b) => numMedidas(b) - numMedidas(a));
    if (resto[0] && d.apoyos.length > 2) elegidos.push(resto[0]);
  }
  elegidos.sort((a, b) => a.t - b.t);

  // Zona de la imagen ampliada y de los textos según la orientación.
  const zona = vertical ? { x: 0, y: 300, w: W, h: 1220 } : { x: 0, y: 0, w: 1180, h: H };
  const apoyo = (t, ap, img) => {
    // Encuadre: todos los puntos medidos de ese apoyo, con margen.
    const pts = ['overstride', 'tibia', 'rodilla'].flatMap((k) => ap[k]?.puntos || []);
    let x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0]));
    let y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
    const m = Math.max(x1 - x0, y1 - y0) * 0.3 + 30;
    x0 -= m; x1 += m; y0 -= m; y1 += m;
    const s = Math.min(zona.w / (x1 - x0), zona.h / (y1 - y0), (6 * Math.max(W, H)) / Math.max(vw, vh));
    const tx = zona.x + zona.w / 2 - ((x0 + x1) / 2) * s, ty = zona.y + zona.h / 2 - ((y0 + y1) / 2) * s;
    const P = (p) => [tx + p[0] * s, ty + p[1] * s];
    ctx.fillStyle = FONDO;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath(); ctx.rect(zona.x, zona.y, zona.w, zona.h); ctx.clip();
    ctx.drawImage(img, tx, ty, vw * s, vh * s);
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.fillRect(zona.x, zona.y, zona.w, zona.h);
    const k = Math.max(W, H) / 1920; // grosores
    const a1 = aparece(t, 0.4), a2 = aparece(t, 1.2), a3 = aparece(t, 2.0);
    if (ap.overstride) {
      const cad = P(ap.overstride.puntos[0]), tal = P(ap.overstride.puntos.at(-1));
      ctx.globalAlpha = a1;
      discontinua(cad[0], cad[1], cad[0], tal[1], BLANCO, 5 * k);
      punto(cad, BLANCO, 13 * k);
      linea([cad[0], tal[1]], [cad[0] + (tal[0] - cad[0]) * a1, tal[1]], AMAR, 12 * k);
      punto(tal, AMAR, 14 * k);
      ctx.globalAlpha = 1;
    }
    if (ap.tibia && a2 > 0) {
      const r = P(ap.tibia.puntos[0]), b = P(ap.tibia.puntos.at(-1));
      ctx.globalAlpha = a2;
      discontinua(r[0], r[1], r[0], b[1], ROJO, 4 * k, 14);
      linea(r, [r[0] + (b[0] - r[0]) * a2, r[1] + (b[1] - r[1]) * a2], ROJO, 12 * k);
      punto(r, ROJO, 14 * k);
      punto(b, ROJO, 14 * k);
      ctx.globalAlpha = 1;
    }
    if (ap.rodilla && a3 > 0) {
      const [c, r, b] = ap.rodilla.puntos.map(P);
      ctx.globalAlpha = a3;
      linea(c, r, BLANCO, 8 * k);
      if (!ap.tibia) linea(r, b, BLANCO, 8 * k);
      punto(r, BLANCO, 12 * k);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    // Textos
    const titulo = ap.lado ? `APOYO PIE ${ap.lado === 'izq' ? 'IZQUIERDO' : 'DERECHO'}` : 'APOYO';
    const filas = [];
    if (ap.overstride) filas.push([`Pie por delante de la cadera: ${Math.round(ap.overstride.valor)} %`, AMAR, 0.4]);
    if (ap.tibia) filas.push([`Inclinación de la tibia: ${Math.round(ap.tibia.valor)}°`, ROJO, 1.2]);
    if (ap.rodilla) filas.push([`Rodilla flexionada: ${Math.round(ap.rodilla.valor)}°`, BLANCO, 2.0]);
    if (vertical) {
      texto(titulo, W / 2, 130, { f: F(800, 58), col: AMAR, al: 'center' });
      texto('Primer contacto con el suelo', W / 2, 205, { f: F(400, 40), col: GRIS, al: 'center' });
      filas.forEach(([s, col, t0], i) => chip(s, 50, 1560 + i * 110, { col, a: aparece(t, t0) }));
    } else {
      texto(titulo, 1240, 200, { f: F(800, 58), col: AMAR });
      texto('Primer contacto con el suelo', 1240, 270, { f: F(400, 38), col: GRIS });
      filas.forEach(([s, col, t0], i) => chip(s, 1240, 380 + i * 110, { col, tam: 38, a: aparece(t, t0) }));
    }
  };

  // ---------- Resumen y conclusión ----------
  const filasResumen = [];
  const ladoTxt = (k, u) => {
    const p = d.porLado[k];
    return p.n.izq && p.n.dcha ? ` · izq ${Math.round(p.izq)}${u} · dcho ${Math.round(p.dcha)}${u}` : '';
  };
  if (d.cadencia) {
    const c = Math.round(d.cadencia);
    filasResumen.push({ nombre: 'Cadencia', valor: `${c}`, unidad: 'pasos/min', col: semaforo('cadencia', c), ayuda: 'Orientativo: depende del ritmo (≥ 165)' });
  }
  if (d.medianas.overstride != null) {
    const v = d.medianas.overstride;
    filasResumen.push({ nombre: 'Pie por delante de la cadera', valor: `${Math.round(v)} %`, col: semaforo('overstride', v), ayuda: `Ideal < 10 %${ladoTxt('overstride', ' %')}` });
  }
  if (d.medianas.tibia != null) {
    const v = d.medianas.tibia;
    filasResumen.push({ nombre: 'Inclinación de la tibia', valor: `${Math.round(v)}°`, col: semaforo('tibia', v), ayuda: `Ideal casi vertical (0–6°)${ladoTxt('tibia', '°')}` });
  }
  if (d.medianas.rodilla != null) {
    const v = d.medianas.rodilla;
    filasResumen.push({ nombre: 'Flexión de rodilla al apoyar', valor: `${Math.round(v)}°`, col: semaforo('rodilla', v), ayuda: 'Ideal algo flexionada (≥ 15°)' });
  }
  const resumen = (t, a) => {
    ctx.fillStyle = FONDO;
    ctx.fillRect(0, 0, W, H);
    enTarjeta(() => {
      texto('RESUMEN', 480, 90, { f: F(800, 88), col: AMAR, al: 'center' });
      texto(`Mediana de ${d.apoyos.length} ${d.apoyos.length === 1 ? 'apoyo' : 'apoyos'}`, 480, 160, { f: F(400, 38), col: GRIS, al: 'center' });
      filasResumen.forEach((f, i) => {
        const q = aparece(t, 0.6 + i * 0.6);
        if (q <= 0) return;
        const y = 220 + i * 235;
        ctx.save();
        ctx.globalAlpha = q;
        rr(0, y, 960, 210, 28); ctx.fillStyle = TARJ; ctx.fill();
        rr(0, y, 16, 210, 8); ctx.fillStyle = f.col; ctx.fill();
        texto(f.nombre, 50, y + 58, { f: F(600, 40) });
        texto(f.valor, 50, y + 150, { f: F(800, 88) });
        if (f.unidad) {
          ctx.font = F(800, 88);
          texto(f.unidad, 50 + ctx.measureText(f.valor).width + 20, y + 150, { f: F(400, 34), col: GRIS });
        }
        const et = NOMBRE_SEMAFORO[f.col];
        ctx.font = F(700, 36);
        const we = ctx.measureText(et).width + 44;
        rr(910 - we, y + 95, we, 60, 30); ctx.fillStyle = f.col; ctx.fill();
        texto(et, 910 - we / 2, y + 137, { f: F(700, 36), col: FONDO, al: 'center' });
        texto(f.ayuda, 50, y + 192, { f: F(400, 30), col: GRIS });
        ctx.restore();
      });
      texto('Valores orientativos (± unos grados).', 480, 220 + filasResumen.length * 235 + 40, { f: F(400, 30), col: GRIS, al: 'center', a: aparece(t, 3.5) });
    });
    negro(a);
  };

  // Frases de la conclusión según el semáforo.
  const conclusiones = [];
  const bien = (s1, s2) => conclusiones.push({ ok: true, s1, s2 });
  const mejorar = (s1, s2) => conclusiones.push({ ok: false, s1, s2 });
  if (d.cadencia) {
    if (semaforo('cadencia', d.cadencia) === VERDE) bien('Buena cadencia', `${Math.round(d.cadencia)} pasos por minuto`);
    else mejorar('Pasos más cortos y rápidos', `Sube la cadencia a unos ${Math.round((d.cadencia * 1.07) / 5) * 5} pasos/min`);
  }
  if (d.medianas.overstride != null) {
    if (semaforo('overstride', d.medianas.overstride) === VERDE) bien('Pie bajo la cadera', 'Apoyas cerca del centro del cuerpo');
    else mejorar('Apoya el pie más debajo del cuerpo', 'Piensa en caer bajo la cadera, no delante');
  }
  if (d.medianas.tibia != null) {
    if (semaforo('tibia', d.medianas.tibia) === VERDE) bien('Tibia vertical al apoyar', 'El pie no frena la zancada');
    else mejorar('El pie llega por delante', 'La tibia inclinada frena cada paso');
  }
  if (d.medianas.rodilla != null) {
    if (semaforo('rodilla', d.medianas.rodilla) === VERDE) bien('Buena amortiguación', 'Rodilla flexionada al tocar el suelo');
    else mejorar('Rodilla más suave al aterrizar', 'Ni bloqueada ni estirada');
  }
  if (asim) mejorar('A vigilar', `El pie ${asim.masAdelante === 'izq' ? 'izquierdo' : 'derecho'} apoya más adelantado`);
  conclusiones.sort((a, b) => Number(b.ok) - Number(a.ok));

  const conclusion = (t, a) => {
    ctx.fillStyle = FONDO;
    ctx.fillRect(0, 0, W, H);
    enTarjeta(() => {
      texto('CONCLUSIÓN', 480, 110, { f: F(800, 88), col: AMAR, al: 'center' });
      const alto = Math.min(220, 1000 / Math.max(1, conclusiones.length));
      conclusiones.forEach((c, i) => {
        const q = aparece(t, 0.6 + i * 0.7);
        if (q <= 0) return;
        const y = 230 + i * alto;
        ctx.save();
        ctx.globalAlpha = q;
        punto([60, y + 50], c.ok ? AMAR : NARANJA, 52);
        ctx.strokeStyle = FONDO;
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        if (c.ok) { ctx.moveTo(38, y + 52); ctx.lineTo(54, y + 68); ctx.lineTo(84, y + 32); }
        else { ctx.moveTo(36, y + 50); ctx.lineTo(82, y + 50); ctx.moveTo(64, y + 32); ctx.lineTo(84, y + 50); ctx.lineTo(64, y + 68); }
        ctx.stroke();
        texto(c.s1, 140, y + 42, { f: F(700, 44) });
        texto(c.s2, 140, y + 96, { f: F(400, 34), col: GRIS });
        ctx.restore();
      });
    });
    negro(a);
  };

  // Plan: cómo lo vamos a mejorar (pasos concretos según lo que haya salido mejorable).
  const plan = [];
  const sv = (id, v) => v != null && semaforo(id, v) !== VERDE;
  const cadMala = d.cadencia && sv('cadencia', d.cadencia);
  const apoyoMalo = sv('overstride', d.medianas.overstride) || sv('tibia', d.medianas.tibia);
  // Redactado en primera persona del plural: le habla el entrenador («vamos a…»).
  if (cadMala) {
    const c2 = Math.round((d.cadencia * 1.07) / 5) * 5;
    plan.push({ s1: `Vamos a subir la cadencia hacia ${c2} pasos/min`, s2: 'Lo haremos con música a ese ritmo, en tramos cortos de tiempo' });
  }
  if (apoyoMalo) plan.push({ s1: 'Daremos pasos cortos, cayendo bajo la cadera', s2: 'Al subir la cadencia, el pie se acercará solo al cuerpo' });
  if (cadMala || apoyoMalo) plan.push({ s1: 'El trabajo de pliometría nos ayudará a mejorarlo', s2: 'Apoyos más cortos y reactivos en cada paso' });
  if (sv('rodilla', d.medianas.rodilla)) plan.push({ s1: 'Trabajaremos un aterrizaje más suave', s2: 'Con la rodilla algo flexionada al tocar la cinta' });
  if (asim) {
    const p = asim.masAdelante === 'izq' ? 'izquierda' : 'derecha';
    plan.push({ s1: `Más adelante, atención a la pierna ${p}`, s2: 'Por si hubiera una descompensación, con trabajo a una pierna' });
  }
  if (!plan.length) plan.push({ s1: 'Mantendremos lo que estamos haciendo', s2: 'Tu técnica de apoyo está en buenos rangos' });
  plan.push({ s1: 'Lo revisaremos en 4–6 semanas', s2: 'Repetiremos el vídeo, en cámara lenta y con el móvil apoyado' });

  const mejora = (t, a) => {
    ctx.fillStyle = FONDO;
    ctx.fillRect(0, 0, W, H);
    enTarjeta(() => {
      texto('CÓMO LO VAMOS', 480, 100, { f: F(800, 76), col: AMAR, al: 'center' });
      texto('A MEJORAR', 480, 190, { f: F(800, 76), col: AMAR, al: 'center' });
      const alto = Math.min(210, 960 / Math.max(1, plan.length));
      plan.forEach((c, i) => {
        const q = aparece(t, 0.6 + i * 0.8);
        if (q <= 0) return;
        const y = 280 + i * alto;
        ctx.save();
        ctx.globalAlpha = q;
        punto([60, y + 50], AMAR, 52);
        texto(String(i + 1), 60, y + 68, { f: F(800, 50), col: FONDO, al: 'center' });
        texto(c.s1, 140, y + 42, { f: cabe(c.s1, 700, 42, 800) });
        texto(c.s2, 140, y + 94, { f: cabe(c.s2, 400, 32, 800), col: GRIS });
        ctx.restore();
      });
    });
    negro(a);
  };
  // Tipo de letra que hace que el texto quepa en «max» píxeles (lo reduce si hace falta).
  const cabe = (s, peso, tam, max) => {
    ctx.font = F(peso, tam);
    const w = ctx.measureText(s).width;
    return w <= max ? F(peso, tam) : F(peso, Math.floor((tam * max) / w));
  };

  const portada = (t, img) => {
    fondo(img, 0.6);
    const cy = H / 2;
    texto('ANÁLISIS', W / 2, cy - 140, { f: F(900, 120), col: AMAR, al: 'center', a: aparece(t, 0.1) });
    texto('DE CARRERA', W / 2, cy - 10, { f: F(900, 120), col: AMAR, al: 'center', a: aparece(t, 0.3) });
    texto('¿Cómo apoyas el pie al correr?', W / 2, cy + 100, { f: F(600, 50), al: 'center', a: aparece(t, 0.9) });
    const pie = [cliente, fecha && fecha.split('-').reverse().join('/')].filter(Boolean).join(' · ');
    if (pie) texto(pie, W / 2, cy + 180, { f: F(400, 38), col: '#d4d4d8', al: 'center', a: aparece(t, 1.4) });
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

  const nPortada = Math.round(D_PORTADA * FPS), nApoyo = Math.round(D_APOYO * FPS);
  const nResumen = filasResumen.length ? Math.round(D_RESUMEN * FPS) : 0;
  const nConclusion = conclusiones.length ? Math.round(D_CONCLUSION * FPS) : 0;
  const nMejora = Math.round(D_MEJORA * FPS);
  const total = nPortada + nCarrera + elegidos.length * nApoyo + nResumen + nConclusion + nMejora;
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
    const imgPortada = await captura(tIni);
    for (let i = 0; i < nPortada; i++) { portada(i / FPS, imgPortada); negro(entraYSale(i / FPS, D_PORTADA)); await codificar(); }

    let ultimoT = -1;
    for (let i = 0; i < nCarrera; i++) {
      const t = Math.min(tFin, tIni + i * paso);
      const tf = centroFotograma(t, fps, duracion);
      if (tf !== ultimoT) { await buscar(video, tf); ultimoT = tf; }
      carrera(t);
      negro(Math.min(aparece(i, 0, 8), 1 - aparece(i, nCarrera - 8, 8)));
      await codificar();
    }

    for (const ap of elegidos) {
      const img = await captura(ap.t);
      for (let i = 0; i < nApoyo; i++) { apoyo(i / FPS, ap, img); negro(entraYSale(i / FPS, D_APOYO)); await codificar(); }
    }
    for (let i = 0; i < nResumen; i++) { resumen(i / FPS, entraYSale(i / FPS, D_RESUMEN)); await codificar(); }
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
