// Dibujo de anotaciones sobre el lienzo (canvas) y detección de clics sobre ellas.
//
// Todas las coordenadas se guardan en PÍXELES DEL VÍDEO ORIGINAL, de modo que
// las anotaciones quedan en su sitio aunque cambie el tamaño de la ventana o el zoom.
// El grosor y el tamaño del texto se guardan en "unidades" relativas a un vídeo de 720p,
// y se escalan con factorEscala() para que se vean igual en vídeos de cualquier resolución.

/** Factor de escala para grosores y textos según la resolución del vídeo. */
export function factorEscala(anchoVideo, altoVideo) {
  return Math.max(0.5, Math.min(anchoVideo, altoVideo) / 720);
}

/** ¿Debe verse esta anotación en el instante t? (fin = null significa "hasta el final") */
export function esVisible(a, t) {
  const margen = 0.02; // tolerancia de ~medio fotograma
  return t >= a.inicio - margen && (a.fin == null || t <= a.fin + margen);
}

/** Dibuja una anotación. k = factorEscala. */
export function dibujarAnotacion(ctx, a, k, seleccionada = false) {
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
    default:
      break;
  }

  if (seleccionada) {
    const c = cajaAnotacion(ctx, a, k);
    ctx.shadowBlur = 0;
    ctx.setLineDash([6 * k, 4 * k]);
    ctx.lineWidth = 1.5 * k;
    ctx.strokeStyle = '#ffffff';
    const m = 6 * k;
    ctx.strokeRect(c.x0 - m, c.y0 - m, c.x1 - c.x0 + 2 * m, c.y1 - c.y0 + 2 * m);
  }
  ctx.restore();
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
export function cajaAnotacion(ctx, a, k) {
  const p = a.puntos;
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
    case 'libre':
      if (p.length === 1) return Math.hypot(x - p[0][0], y - p[0][1]) <= tol;
      for (let i = 1; i < p.length; i++) {
        if (distSegmento(x, y, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]) <= tol) return true;
      }
      return false;
    case 'linea':
    case 'flecha': {
      const a0 = p[0], a1 = p[p.length - 1];
      return distSegmento(x, y, a0[0], a0[1], a1[0], a1[1]) <= tol;
    }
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
};
