// Dibujo de anotaciones sobre el lienzo (canvas) y detección de clics sobre ellas.
//
// Todas las coordenadas se guardan en PÍXELES DEL VÍDEO ORIGINAL, de modo que
// las anotaciones quedan en su sitio aunque cambie el tamaño de la ventana o el zoom.
// El grosor y el tamaño del texto se guardan en "unidades" relativas a un vídeo de 720p,
// y se escalan con factorEscala() para que se vean igual en vídeos de cualquier resolución.

/** Factor de escala para grosores y textos según la resolución del vídeo
 *  (basado en el lado largo, para que se lean igual en vídeos verticales y horizontales). */
export function factorEscala(anchoVideo, altoVideo) {
  return Math.max(0.5, Math.max(anchoVideo, altoVideo) / 700);
}

/** ¿Debe verse esta anotación en el instante t? (fin = null significa "hasta el final") */
export function esVisible(a, t) {
  const margen = 0.02; // tolerancia de ~medio fotograma
  return t >= a.inicio - margen && (a.fin == null || t <= a.fin + margen);
}

/** Dibuja una anotación. k = factorEscala; dims = { w, h } resolución del vídeo. */
export function dibujarAnotacion(ctx, a, k, seleccionada = false, dims = { w: 0, h: 0 }) {
  const p = a.puntos;
  if (!p || p.length === 0) return;
  const grosor = a.grosor * k;

  ctx.save();
  ctx.strokeStyle = a.color;
  ctx.fillStyle = a.color;
  ctx.lineWidth = grosor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Sombra suave para que se lea sobre fondos claros y oscuros.
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 3 * k;

  switch (a.tipo) {
    case 'esqueleto':
      // Esqueleto automático (Fase 7): lo dibuja su propia función, en el instante t.
      ctx.restore();
      a.dibujar?.(ctx, dims.t ?? 0, k);
      return;
    case 'trayectoria': {
      // Trayectoria de la barra: completa en tenue, y lo ya recorrido (hasta el instante t) en firme.
      if (a.oculta) break;
      const ts = a.tiempos || [];
      const t = dims.t ?? Infinity;
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
      ctx.stroke();
      ctx.globalAlpha = 1;
      let ult = -1;
      for (let i = 0; i < ts.length && ts[i] <= t + 0.001; i++) ult = i;
      if (ult > 0) {
        ctx.beginPath();
        ctx.moveTo(p[0][0], p[0][1]);
        for (let i = 1; i <= ult; i++) ctx.lineTo(p[i][0], p[i][1]);
        ctx.stroke();
      }
      if (ult >= 0 && ult < ts.length - 1 || (ult === ts.length - 1 && t - ts[ult] < 0.1)) {
        ctx.beginPath();
        ctx.arc(p[ult][0], p[ult][1], grosor * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = grosor * 0.6;
        ctx.stroke();
      }
      break;
    }
    case 'libre': {
      ctx.beginPath();
      ctx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
      if (p.length === 1) ctx.lineTo(p[0][0] + 0.1, p[0][1]);
      ctx.stroke();
      break;
    }
    case 'linea':
    case 'flecha': {
      const [a0, a1] = [p[0], p[p.length - 1]];
      ctx.beginPath();
      ctx.moveTo(a0[0], a0[1]);
      ctx.lineTo(a1[0], a1[1]);
      ctx.stroke();
      if (a.tipo === 'flecha') dibujarPuntaFlecha(ctx, a0, a1, grosor);
      break;
    }
    case 'rect': {
      const [a0, a1] = [p[0], p[p.length - 1]];
      ctx.strokeRect(a0[0], a0[1], a1[0] - a0[0], a1[1] - a0[1]);
      break;
    }
    case 'circulo': {
      // Elipse inscrita en el rectángulo arrastrado.
      const [a0, a1] = [p[0], p[p.length - 1]];
      const cx = (a0[0] + a1[0]) / 2, cy = (a0[1] + a1[1]) / 2;
      const rx = Math.abs(a1[0] - a0[0]) / 2, ry = Math.abs(a1[1] - a0[1]) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(rx, 0.5), Math.max(ry, 0.5), 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'texto': {
      const tam = (a.tamano || 28) * k;
      ctx.font = `600 ${tam}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
      ctx.textBaseline = 'top';
      const lineas = String(a.texto || '').split('\n');
      // Fondo semitransparente detrás del texto para que se lea bien.
      const ancho = Math.max(...lineas.map((l) => ctx.measureText(l).width));
      const alto = lineas.length * tam * 1.2;
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p[0][0] - tam * 0.25, p[0][1] - tam * 0.15, ancho + tam * 0.5, alto + tam * 0.2);
      ctx.fillStyle = a.color;
      lineas.forEach((l, i) => ctx.fillText(l, p[0][0], p[0][1] + i * tam * 1.2));
      break;
    }
    case 'angulo': {
      // p[0] y p[2] son los extremos; p[1] es el vértice (por ejemplo cadera - RODILLA - tobillo).
      ctx.beginPath();
      ctx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
      ctx.stroke();
      p.forEach((q) => dibujarPunto(ctx, q, grosor));
      if (p.length === 3) {
        const grados = anguloTresPuntos(p[0], p[1], p[2]);
        const a1 = Math.atan2(p[0][1] - p[1][1], p[0][0] - p[1][0]);
        const a2 = Math.atan2(p[2][1] - p[1][1], p[2][0] - p[1][0]);
        const radio = Math.min(dist(p[0], p[1]), dist(p[2], p[1])) * 0.35;
        dibujarArco(ctx, p[1], radio, a1, a2, grosor);
        // Etiqueta en la bisectriz, por fuera del arco.
        const bis = anguloBisectriz(a1, a2);
        etiqueta(ctx, `${prefijo(a)}${Math.round(grados)}°`, p[1][0] + Math.cos(bis) * (radio + 26 * k), p[1][1] + Math.sin(bis) * (radio + 26 * k), k, a.color);
      }
      break;
    }
    case 'inclinacion': {
      // Segmento y su ángulo respecto a la vertical (tronco, tibia...) o, si a.referencia === 'horizontal',
      // respecto a la horizontal (por ejemplo, la caída de pelvis en vista posterior).
      const [a0, a1] = [p[0], p[p.length - 1]];
      ctx.beginPath();
      ctx.moveTo(a0[0], a0[1]);
      ctx.lineTo(a1[0], a1[1]);
      ctx.stroke();
      dibujarPunto(ctx, a0, grosor);
      dibujarPunto(ctx, a1, grosor);
      const horizontal = a.referencia === 'horizontal';
      // Vertical: la referencia sale del punto más bajo. Horizontal: del punto de la izquierda.
      const base = horizontal ? (a0[0] <= a1[0] ? a0 : a1) : (a0[1] >= a1[1] ? a0 : a1);
      const otro = base === a0 ? a1 : a0;
      const largo = dist(a0, a1);
      if (largo > 1) {
        const aRef = horizontal ? 0 : -Math.PI / 2;
        ctx.save();
        ctx.setLineDash([6 * k, 5 * k]);
        ctx.lineWidth = Math.max(1, grosor * 0.6);
        ctx.beginPath();
        ctx.moveTo(base[0], base[1]);
        ctx.lineTo(base[0] + Math.cos(aRef) * largo, base[1] + Math.sin(aRef) * largo);
        ctx.stroke();
        ctx.restore();
        const grados = horizontal ? inclinacionHorizontal(a0, a1) : inclinacionVertical(a0, a1);
        const aSeg = Math.atan2(otro[1] - base[1], otro[0] - base[0]);
        const radio = largo * (horizontal ? 0.45 : 0.3);
        dibujarArco(ctx, base, radio, aRef, aSeg, grosor);
        const bis = anguloBisectriz(aRef, aSeg);
        etiqueta(ctx, `${prefijo(a)}${Math.round(grados)}°`, base[0] + Math.cos(bis) * (radio + 26 * k), base[1] + Math.sin(bis) * (radio + 26 * k), k, a.color);
      }
      break;
    }
    case 'overstride': {
      // p[0] = cadera (trocánter), p[1] = talón/tobillo en el contacto inicial.
      // Se dibuja la vertical que baja desde la cadera y la distancia horizontal hasta el pie.
      const [cad, pie] = [p[0], p[p.length - 1]];
      const suelo = [cad[0], pie[1]];
      ctx.save();
      ctx.setLineDash([6 * k, 5 * k]);
      ctx.lineWidth = Math.max(1, grosor * 0.6);
      ctx.beginPath();
      ctx.moveTo(cad[0], cad[1]);
      ctx.lineTo(suelo[0], suelo[1]);
      ctx.moveTo(cad[0], cad[1]);
      ctx.lineTo(pie[0], pie[1]);
      ctx.stroke();
      ctx.restore();
      // Distancia horizontal (lo que "sobrepasa" el pie a la cadera).
      ctx.beginPath();
      ctx.moveTo(suelo[0], suelo[1]);
      ctx.lineTo(pie[0], pie[1]);
      ctx.stroke();
      [cad, pie].forEach((q) => dibujarPunto(ctx, q, grosor));
      const m = medidaOverstride(a);
      if (m) {
        etiqueta(ctx, `${prefijo(a)}${m.pct.toFixed(0)}% · ${Math.round(m.grados)}°`, (suelo[0] + pie[0]) / 2, pie[1] + 28 * k, k, a.color);
      }
      break;
    }
    case 'vertical': {
      ctx.setLineDash([10 * k, 6 * k]);
      ctx.beginPath();
      ctx.moveTo(p[0][0], 0);
      ctx.lineTo(p[0][0], dims.h);
      ctx.stroke();
      break;
    }
    case 'horizontal': {
      ctx.setLineDash([10 * k, 6 * k]);
      ctx.beginPath();
      ctx.moveTo(0, p[0][1]);
      ctx.lineTo(dims.w, p[0][1]);
      ctx.stroke();
      break;
    }
    default:
      break;
  }

  if (seleccionada) {
    ctx.setLineDash([]);
    if (TIPOS_CON_PUNTOS.includes(a.tipo)) {
      // Asas blancas en cada punto: se pueden arrastrar para ajustar.
      ctx.shadowBlur = 0;
      for (const q of p) {
        ctx.beginPath();
        ctx.arc(q[0], q[1], 7 * k, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 2 * k;
        ctx.strokeStyle = '#2563eb';
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    const c = cajaAnotacion(ctx, a, k, dims);
    ctx.shadowBlur = 0;
    ctx.setLineDash([6 * k, 4 * k]);
    ctx.lineWidth = 1.5 * k;
    ctx.strokeStyle = '#ffffff';
    const m = 6 * k;
    ctx.strokeRect(c.x0 - m, c.y0 - m, c.x1 - c.x0 + 2 * m, c.y1 - c.y0 + 2 * m);
  }
  ctx.restore();
}

/** Tipos cuyos puntos se pueden arrastrar uno a uno con la herramienta Seleccionar. */
export const TIPOS_CON_PUNTOS = ['linea', 'flecha', 'angulo', 'inclinacion', 'overstride'];

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Ángulo (0–180°) en el vértice b formado por los puntos a-b-c. */
export function anguloTresPuntos(a, b, c) {
  const v1 = [a[0] - b[0], a[1] - b[1]];
  const v2 = [c[0] - b[0], c[1] - b[1]];
  const n = Math.hypot(...v1) * Math.hypot(...v2);
  if (!n) return 0;
  const cos = Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / n));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Inclinación (0–90°) de un segmento respecto a la vertical. */
export function inclinacionVertical(a, b) {
  const dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]);
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

/** Inclinación (0–90°) de un segmento respecto a la horizontal. */
export function inclinacionHorizontal(a, b) {
  const dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

/** Overstriding: distancia horizontal cadera-pie en % de la longitud cadera-pie, y su ángulo con la vertical. */
export function medidaOverstride(a) {
  const [cad, pie] = [a.puntos[0], a.puntos[a.puntos.length - 1]];
  const largo = dist(cad, pie);
  if (largo < 1) return null;
  const dx = pie[0] - cad[0];
  return { pct: (Math.abs(dx) / largo) * 100, grados: inclinacionVertical(cad, pie), dx };
}

/** Nombre corto de la plantilla delante del valor (por ejemplo "Tibia (izq) 8°"). */
function prefijo(a) {
  if (!a.etiqueta) return '';
  return a.lado ? `${a.etiqueta} (${a.lado}) ` : `${a.etiqueta} `;
}

/** Ángulo de la bisectriz del arco más corto entre a1 y a2. */
function anguloBisectriz(a1, a2) {
  let d = a2 - a1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a1 + d / 2;
}

function dibujarArco(ctx, centro, radio, a1, a2, grosor) {
  let d = a2 - a1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  ctx.save();
  ctx.lineWidth = Math.max(1, grosor * 0.6);
  ctx.beginPath();
  ctx.arc(centro[0], centro[1], Math.max(radio, 4), a1, a1 + d, d < 0);
  ctx.stroke();
  ctx.restore();
}

function dibujarPunto(ctx, q, grosor) {
  ctx.beginPath();
  ctx.arc(q[0], q[1], Math.max(3, grosor * 0.9), 0, Math.PI * 2);
  ctx.fill();
}

/** Texto con fondo oscuro, centrado en (x, y). */
function etiqueta(ctx, texto, x, y, k, color) {
  const tam = 24 * k;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.font = `700 ${tam}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(texto).width + tam * 0.6;
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x - w / 2, y - tam * 0.7, w, tam * 1.4, tam * 0.3);
  else ctx.rect(x - w / 2, y - tam * 0.7, w, tam * 1.4);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(texto, x, y);
  ctx.restore();
}

/** Valor medido de una anotación de ángulo, en grados (o null). */
export function valorAngulo(a) {
  if (a.tipo === 'angulo' && a.puntos.length === 3) return anguloTresPuntos(...a.puntos);
  if (a.tipo === 'inclinacion') {
    const [p0, p1] = [a.puntos[0], a.puntos[a.puntos.length - 1]];
    return a.referencia === 'horizontal' ? inclinacionHorizontal(p0, p1) : inclinacionVertical(p0, p1);
  }
  if (a.tipo === 'overstride') return medidaOverstride(a)?.grados ?? null;
  return null;
}

/** Texto del valor medido (para listas e informes). */
export function textoMedida(a) {
  if (a.tipo === 'overstride') {
    const m = medidaOverstride(a);
    return m ? `${m.pct.toFixed(0)} % de la pierna · ${Math.round(m.grados)}°` : '';
  }
  const v = valorAngulo(a);
  return v == null ? '' : `${Math.round(v)}°`;
}

function dibujarPuntaFlecha(ctx, desde, hasta, grosor) {
  const ang = Math.atan2(hasta[1] - desde[1], hasta[0] - desde[0]);
  const largo = Math.max(10, grosor * 4);
  ctx.beginPath();
  ctx.moveTo(hasta[0], hasta[1]);
  ctx.lineTo(hasta[0] - largo * Math.cos(ang - Math.PI / 7), hasta[1] - largo * Math.sin(ang - Math.PI / 7));
  ctx.lineTo(hasta[0] - largo * Math.cos(ang + Math.PI / 7), hasta[1] - largo * Math.sin(ang + Math.PI / 7));
  ctx.closePath();
  ctx.fill();
}

/** Rectángulo que ocupa una anotación (para seleccionar y borrar). */
export function cajaAnotacion(ctx, a, k, dims = { w: 0, h: 0 }) {
  const p = a.puntos;
  if (a.tipo === 'vertical') return { x0: p[0][0], y0: 0, x1: p[0][0], y1: dims.h };
  if (a.tipo === 'horizontal') return { x0: 0, y0: p[0][1], x1: dims.w, y1: p[0][1] };
  if (a.tipo === 'texto') {
    const tam = (a.tamano || 28) * k;
    ctx.save();
    ctx.font = `600 ${tam}px system-ui, sans-serif`;
    const lineas = String(a.texto || '').split('\n');
    const ancho = Math.max(...lineas.map((l) => ctx.measureText(l).width));
    ctx.restore();
    return { x0: p[0][0], y0: p[0][1], x1: p[0][0] + ancho, y1: p[0][1] + lineas.length * tam * 1.2 };
  }
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** Distancia de un punto a un segmento. */
function distSegmento(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** ¿El punto (x, y) toca la anotación? tolerancia en píxeles de vídeo. */
export function tocaAnotacion(ctx, a, k, x, y, tolerancia) {
  const p = a.puntos;
  const tol = tolerancia + (a.grosor * k) / 2;
  switch (a.tipo) {
    case 'trayectoria':
    case 'libre':
      if (p.length === 1) return Math.hypot(x - p[0][0], y - p[0][1]) <= tol;
      for (let i = 1; i < p.length; i++) {
        if (distSegmento(x, y, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]) <= tol) return true;
      }
      return false;
    case 'linea':
    case 'flecha':
    case 'inclinacion':
    case 'overstride': {
      const a0 = p[0], a1 = p[p.length - 1];
      return distSegmento(x, y, a0[0], a0[1], a1[0], a1[1]) <= tol;
    }
    case 'angulo':
      for (let i = 1; i < p.length; i++) {
        if (distSegmento(x, y, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]) <= tol) return true;
      }
      return false;
    case 'vertical':
      return Math.abs(x - p[0][0]) <= tol;
    case 'horizontal':
      return Math.abs(y - p[0][1]) <= tol;
    case 'rect': {
      const a0 = p[0], a1 = p[p.length - 1];
      const lados = [
        [a0[0], a0[1], a1[0], a0[1]], [a1[0], a0[1], a1[0], a1[1]],
        [a1[0], a1[1], a0[0], a1[1]], [a0[0], a1[1], a0[0], a0[1]],
      ];
      return lados.some((s) => distSegmento(x, y, ...s) <= tol);
    }
    case 'circulo': {
      const a0 = p[0], a1 = p[p.length - 1];
      const cx = (a0[0] + a1[0]) / 2, cy = (a0[1] + a1[1]) / 2;
      const rx = Math.max(Math.abs(a1[0] - a0[0]) / 2, 1), ry = Math.max(Math.abs(a1[1] - a0[1]) / 2, 1);
      // Distancia aproximada al borde de la elipse.
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
      return Math.abs(d - 1) * Math.min(rx, ry) <= tol;
    }
    case 'texto': {
      const c = cajaAnotacion(ctx, a, k);
      return x >= c.x0 - tol && x <= c.x1 + tol && y >= c.y0 - tol && y <= c.y1 + tol;
    }
    default:
      return false;
  }
}

/** Nombre legible de cada tipo de anotación. */
export const NOMBRES_TIPO = {
  libre: 'Dibujo libre',
  linea: 'Línea',
  flecha: 'Flecha',
  circulo: 'Círculo',
  rect: 'Rectángulo',
  texto: 'Texto',
  angulo: 'Ángulo',
  inclinacion: 'Inclinación respecto a la vertical',
  vertical: 'Línea vertical',
  horizontal: 'Línea horizontal',
  overstride: 'Overstriding',
  trayectoria: 'Trayectoria de la barra',
  esqueleto: 'Esqueleto',
};
