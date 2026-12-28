// Fase 4: informe en PDF para el cliente.
// Incluye: datos del análisis, resumen, datos de carrera, medidas y cada nota con la imagen
// del momento (con los dibujos). Se genera en el navegador con la librería jsPDF.

import { videoAuxiliar, buscar, centroFotograma, pintarFotograma, puntosDePausa, NOMBRE_PRIORIDAD } from './exportar.js';
import { textoMedida, NOMBRES_TIPO } from './draw.js';
import { calcularCarrera } from './carrera.js';
import { analizarBarra, nivelEsfuerzo, direccionDe } from './barra.js';
import { formatTime } from './time.js';

const A4 = { w: 210, h: 297 };
const M = 15; // margen en mm
const RGB = { principal: [229, 72, 77], secundaria: [214, 140, 20], positivo: [48, 164, 108], texto: [31, 35, 40], tenue: [107, 114, 128], borde: [223, 227, 232] };
const TITULO_SECCION = { principal: 'Correcciones principales', secundaria: 'Correcciones secundarias', positivo: 'Puntos positivos' };

export function fechaLarga(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

/** Captura el fotograma del instante t con sus dibujos, como imagen JPEG. */
async function captura(video, anotaciones, t, fps, maxLado = 1000) {
  await buscar(video, centroFotograma(t, fps, video.duration));
  const s = Math.min(1, maxLado / Math.max(video.videoWidth, video.videoHeight));
  const cv = document.createElement('canvas');
  cv.width = Math.round(video.videoWidth * s);
  cv.height = Math.round(video.videoHeight * s);
  pintarFotograma(cv.getContext('2d'), video, anotaciones, t, cv.width, cv.height);
  return { url: cv.toDataURL('image/jpeg', 0.85), w: cv.width, h: cv.height };
}

/**
 * Crea el PDF. datos: { url, doc, fps, cliente, ejercicio, fecha, nombreArchivo }.
 * alProgresar(fraccion). Devuelve un Blob.
 */
export async function crearInforme({ url, doc, fps, cliente, ejercicio, fecha, nombreArchivo, alProgresar }) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const video = await videoAuxiliar(url);
  const ancho = A4.w - 2 * M;
  let y = M;

  const color = (c) => pdf.setTextColor(...c);
  const fuente = (tam, estilo = 'normal') => { pdf.setFont('helvetica', estilo); pdf.setFontSize(tam); };
  const alto = (tam) => tam * 0.42; // alto de línea aproximado en mm
  const asegurar = (h) => { if (y + h > A4.h - M - 8) { pdf.addPage(); y = M; } };
  const parrafo = (texto, tam = 10.5, estilo = 'normal', c = RGB.texto, x = M, w = ancho) => {
    fuente(tam, estilo);
    color(c);
    for (const l of pdf.splitTextToSize(texto, w)) {
      asegurar(alto(tam));
      pdf.text(l, x, y + alto(tam) * 0.8);
      y += alto(tam);
    }
  };
  const seccion = (texto, c = RGB.texto) => {
    asegurar(16);
    y += 5;
    parrafo(texto, 14, 'bold', c);
    pdf.setDrawColor(...(c === RGB.texto ? RGB.borde : c));
    pdf.setLineWidth(0.4);
    pdf.line(M, y + 1, M + ancho, y + 1);
    y += 4;
  };

  try {
    // --- Cabecera ---
    parrafo('Informe de análisis de técnica', 20, 'bold');
    y += 1;
    const sub = [cliente, ejercicio, fechaLarga(fecha)].filter(Boolean).join('  ·  ') || nombreArchivo;
    parrafo(sub, 12, 'normal', RGB.tenue);
    y += 3;

    // --- Resumen ---
    const cuenta = (p) => doc.notas.filter((n) => n.prioridad === p).length;
    const partes = [
      [cuenta('principal'), 'corrección principal', 'correcciones principales'],
      [cuenta('secundaria'), 'corrección secundaria', 'correcciones secundarias'],
      [cuenta('positivo'), 'punto positivo', 'puntos positivos'],
    ].filter(([c]) => c > 0).map(([c, s, p]) => `${c} ${c === 1 ? s : p}`);
    if (partes.length) parrafo(partes.join('  ·  '), 11);

    // --- Carrera ---
    if (doc.tipo === 'carrera') {
      const r = calcularCarrera(doc.carrera);
      const lineas = [];
      if (r.cadencia) lineas.push(`Cadencia: ${Math.round(r.cadencia)} pasos por minuto`);
      if (r.contacto.total) {
        const lado = (v) => (v ? `${Math.round(v)} ms` : '-');
        lineas.push(`Tiempo de contacto: ${Math.round(r.contacto.total)} ms (izquierdo ${lado(r.contacto.izq)}, derecho ${lado(r.contacto.dcha)})`);
      }
      if (r.vuelo.total) lineas.push(`Tiempo de vuelo: ${Math.round(r.vuelo.total)} ms`);
      if (lineas.length) {
        seccion('Carrera');
        lineas.forEach((l) => parrafo(l));
      }
    }

    // --- Velocidad de la barra ---
    const barra = doc.tipo === 'fuerza' ? analizarBarra(doc) : null;
    if (barra?.incluidas) {
      seccion('Velocidad de la barra');
      const validas = barra.reps.filter((r) => r.incluida);
      const v1 = barra.ref.vMedia; // la repetición más rápida
      const fmtV = (v) => (barra.unidad ? `${v.toFixed(2).replace('.', ',')} m/s` : `${Math.round((v / v1) * 100)} % de la más rápida`);
      if (barra.perdida != null) parrafo(`Pérdida de velocidad de la repetición más rápida (${barra.ref.n}.ª) a la última: ${Math.round(barra.perdida)} %`, 12, 'bold');
      const nivel = barra.incluidas >= 2 ? nivelEsfuerzo(barra.perdida) : null;
      if (nivel) parrafo(`Nivel de esfuerzo: ${nivel.nombre} (${nivel.rir}, orientativo)`, 11, 'normal');
      parrafo(`${barra.incluidas} repeticiones. Velocidad media de cada ${direccionDe(doc.barra).fase}:`, 10.5);
      y += 1;
      // Imagen de la trayectoria (al final de la última repetición) y, al lado, la lista de repeticiones.
      const imgWb = video.videoHeight > video.videoWidth ? 50 : 75;
      const imgHb = Math.min(85, (imgWb * video.videoHeight) / video.videoWidth);
      const imgWbReal = (imgHb * video.videoWidth) / video.videoHeight;
      asegurar(imgHb + 4);
      const ultima = validas[validas.length - 1];
      const img = await captura(video, doc.anotaciones.map((a) => (a.tipo === 'trayectoria' ? { ...a, oculta: false } : a)), ultima.fin, fps);
      pdf.addImage(img.url, 'JPEG', M, y, imgWbReal, imgHb);
      const yIni = y;
      for (const r of validas) {
        parrafo(`Rep. ${r.n}:  ${fmtV(r.vMedia)}${r.n > 1 && r.perdida != null ? `   (pérdida ${Math.round(r.perdida)} %)` : ''}`, 10.5, 'normal', RGB.texto, M + imgWbReal + 6, ancho - imgWbReal - 6);
      }
      y = Math.max(y, yIni + imgHb) + 4;
    }

    // --- Medidas (ángulos, inclinaciones, overstriding) ---
    const medidas = doc.anotaciones
      .map((a) => ({ a, v: textoMedida(a) }))
      .filter((m) => m.v)
      .sort((p, q) => p.a.inicio - q.a.inicio);
    if (medidas.length) {
      seccion('Medidas');
      for (const { a, v } of medidas) {
        const nombre = a.etiqueta ? `${a.etiqueta}${a.lado ? ` (${a.lado})` : ''}` : NOMBRES_TIPO[a.tipo] || 'Medida';
        parrafo(`${nombre}: ${v}   (en ${formatTime(a.inicio)})`);
      }
    }

    // --- Notas, con la imagen de cada momento ---
    const esVertical = video.videoHeight > video.videoWidth;
    const imgW = esVertical ? 55 : 85;
    const imgH = Math.min(95, (imgW * video.videoHeight) / video.videoWidth);
    const imgWReal = (imgH * video.videoWidth) / video.videoHeight;
    const totalPasos = doc.notas.length + 1;
    let paso = 0;
    for (const prio of ['principal', 'secundaria', 'positivo']) {
      const notas = doc.notas.filter((n) => n.prioridad === prio).sort((a, b) => a.tiempo - b.tiempo);
      if (!notas.length) continue;
      asegurar(imgH + 22); // que el título no quede solo al final de una página
      seccion(TITULO_SECCION[prio], RGB[prio]);
      for (const n of notas) {
        asegurar(imgH + 4);
        const img = await captura(video, doc.anotaciones, n.tiempo, fps);
        pdf.addImage(img.url, 'JPEG', M, y, imgWReal, imgH);
        const x = M + imgWReal + 6, w = ancho - imgWReal - 6;
        const yIni = y;
        parrafo(`${formatTime(n.tiempo)}  ·  ${NOMBRE_PRIORIDAD[n.prioridad]}`, 9.5, 'normal', RGB.tenue, x, w);
        if (n.etiquetas?.length) parrafo(n.etiquetas.join(', '), 12, 'bold', RGB.texto, x, w);
        if (n.texto) { y += 1; parrafo(n.texto, 11, 'normal', RGB.texto, x, w); }
        if (n.audioId) parrafo('(Nota de voz: escúchala en el vídeo)', 9.5, 'italic', RGB.tenue, x, w);
        y = Math.max(y, yIni + imgH) + 6;
        alProgresar?.(++paso / totalPasos);
      }
    }

    // --- Momentos con dibujos pero sin nota ---
    const sinNota = puntosDePausa(doc, 0, video.duration).filter((p) => !p.notas.length && !doc.notas.some((n) => Math.abs(n.tiempo - p.t) < 0.1)).slice(0, 12);
    if (sinNota.length) {
      asegurar(40);
      seccion('Otros momentos marcados');
      const porFila = esVertical ? 4 : 3;
      const w = (ancho - (porFila - 1) * 4) / porFila;
      const h = (w * video.videoHeight) / video.videoWidth;
      for (let i = 0; i < sinNota.length; i++) {
        if (i % porFila === 0) { if (i) y += h + 9; asegurar(h + 9); }
        const img = await captura(video, doc.anotaciones, sinNota[i].t, fps, 700);
        const x = M + (i % porFila) * (w + 4);
        pdf.addImage(img.url, 'JPEG', x, y, w, h);
        fuente(9);
        color(RGB.tenue);
        pdf.text(formatTime(sinNota[i].t), x, y + h + 4);
      }
      y += h + 9;
    }

    if (!doc.notas.length && !medidas.length && !sinNota.length && !barra?.incluidas) {
      y += 6;
      parrafo('Este análisis aún no tiene notas ni dibujos.', 11, 'italic', RGB.tenue);
    }

    // --- Pie de página ---
    const paginas = pdf.getNumberOfPages();
    for (let i = 1; i <= paginas; i++) {
      pdf.setPage(i);
      fuente(8.5);
      color(RGB.tenue);
      pdf.text(`Página ${i} de ${paginas}`, A4.w - M, A4.h - 8, { align: 'right' });
      if (cliente) pdf.text(sub, M, A4.h - 8);
    }
    alProgresar?.(1);
    return pdf.output('blob');
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}
