// Escenario del vídeo: muestra el vídeo, el lienzo de dibujo encima,
// y gestiona el zoom, el desplazamiento y el dibujo con ratón o dedo.
import React, { useEffect, useRef, useState } from 'react';
import { dibujarAnotacion, esVisible, factorEscala, tocaAnotacion, TIPOS_CON_PUNTOS } from '../lib/draw.js';
import { uid } from '../lib/time.js';

const ZOOM_MIN = 1;
const ZOOM_MAX = 8;
// Herramientas que se dibujan arrastrando.
const HERRAMIENTAS_DIBUJO = ['libre', 'linea', 'flecha', 'circulo', 'rect', 'inclinacion', 'overstride'];
// Herramientas que se crean con un solo clic.
const HERRAMIENTAS_CLIC = ['vertical', 'horizontal'];

export default function VideoStage({
  videoRef,
  url,
  herramienta,
  color,
  grosor,
  anotaciones,
  seleccion,
  cuadricula,   // 0 = sin cuadrícula; si no, número de casillas en el lado corto
  zoom,
  setZoom,
  onCrear,      // (anotacion) => void
  plantilla,    // medida de carrera en curso (nombre, ayuda...) o null
  propsNuevas,  // propiedades extra para la próxima anotación (plantilla, etiqueta, lado...)
  onCancelarPlantilla,
  onPunto,      // herramienta 'barra': (punto [x, y] en píxeles del vídeo) => void
  onBorrar,     // (id) => void
  onSeleccionar,// (id | null) => void
  onMover,      // (id, puntos) => void
  onVideoListo, // () => void
  onErrorVideo, // (mensaje) => void
}) {
  const escenarioRef = useRef(null);
  const canvasRef = useRef(null);
  const [caja, setCaja] = useState({ w: 0, h: 0, left: 0, top: 0 }); // tamaño del vídeo en pantalla
  const [dimVideo, setDimVideo] = useState({ w: 0, h: 0 }); // resolución real del vídeo
  const [textoPendiente, setTextoPendiente] = useState(null); // casilla para escribir un texto

  // Referencias "vivas" para usarlas dentro del bucle de dibujo sin recrearlo.
  const vivo = useRef({});
  vivo.current = { anotaciones, seleccion, zoom, dimVideo, caja, cuadricula };
  const trazoRef = useRef(null);   // anotación que se está dibujando ahora mismo
  const arrastreRef = useRef(null); // anotación que se está moviendo
  const punterosRef = useRef(new Map());
  const gestoRef = useRef(null);   // datos del pellizco/desplazamiento en curso
  const anguloRef = useRef(null);  // ángulo a medio marcar: { puntos, provisional }
  const [pasoAngulo, setPasoAngulo] = useState(0); // cuántos puntos del ángulo se han marcado (0-2)
  const lupaCanvasRef = useRef(null);
  const [lupa, setLupa] = useState(null); // lupa bajo el dedo: { sx, sy, vx, vy }
  const lupaRef = useRef(null);
  lupaRef.current = lupa;

  const cancelarAngulo = () => { anguloRef.current = null; setPasoAngulo(0); };

  // Al cambiar de herramienta se cancela el ángulo a medio marcar.
  useEffect(() => { cancelarAngulo(); }, [herramienta]);
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') cancelarAngulo(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);

  // --- Calcular el tamaño del vídeo para que quepa en el escenario ---
  useEffect(() => {
    const el = escenarioRef.current;
    if (!el) return;
    const calcular = () => {
      const { w: vw, h: vh } = vivo.current.dimVideo;
      const cw = el.clientWidth, ch = el.clientHeight;
      if (!vw || !vh || !cw || !ch) return;
      const escala = Math.min(cw / vw, ch / vh);
      const w = vw * escala, h = vh * escala;
      setCaja({ w, h, left: (cw - w) / 2, top: (ch - h) / 2 });
    };
    calcular();
    const ro = new ResizeObserver(calcular);
    ro.observe(el);
    return () => ro.disconnect();
  }, [dimVideo]);

  // --- Ajustar la resolución interna del lienzo (más nítido con zoom) ---
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !caja.w) return;
    const dpr = window.devicePixelRatio || 1;
    const factor = Math.min(dpr * zoom.escala, 4096 / caja.w, 4096 / caja.h);
    cv.width = Math.round(caja.w * factor);
    cv.height = Math.round(caja.h * factor);
  }, [caja, zoom.escala]);

  // --- Bucle de dibujo: repinta las anotaciones visibles en el instante actual ---
  useEffect(() => {
    let id;
    const pintar = () => {
      id = requestAnimationFrame(pintar);
      const cv = canvasRef.current, video = videoRef.current;
      const { anotaciones: lista, seleccion: sel, dimVideo: dv, cuadricula: n } = vivo.current;
      if (!cv || !video || !dv.w) return;
      const ctx = cv.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      // A partir de aquí dibujamos en coordenadas de píxeles del vídeo.
      ctx.setTransform(cv.width / dv.w, 0, 0, cv.height / dv.h, 0, 0);
      const k = factorEscala(dv.w, dv.h);
      const t = video.currentTime;
      const dvt = { w: dv.w, h: dv.h, t }; // el instante sirve para la trayectoria de la barra
      if (n) dibujarCuadricula(ctx, dv, n, k);
      const arr = arrastreRef.current;
      for (const a of lista) {
        if (!esVisible(a, t)) continue;
        const dib = arr && arr.id === a.id ? { ...a, puntos: arr.puntos } : a;
        dibujarAnotacion(ctx, dib, k, a.id === sel, dvt);
      }
      if (trazoRef.current) dibujarAnotacion(ctx, trazoRef.current, k, false, dv);
      const ang = anguloRef.current;
      if (ang) {
        const puntos = ang.provisional && ang.puntos.length < 3 ? [...ang.puntos, ang.provisional] : ang.puntos;
        dibujarAnotacion(ctx, { ...ang.base, puntos }, k, false, dv);
      }
      pintarLupa(video, cv, dv);
    };
    pintar();
    return () => cancelAnimationFrame(id);
  }, [videoRef]);

  // --- Lupa: amplía la zona bajo el dedo para colocar puntos con precisión ---
  const AUMENTO = 3;
  const TAM_LUPA = 120; // píxeles de pantalla
  const pintarLupa = (video, cv, dv) => {
    const l = lupaRef.current, lc = lupaCanvasRef.current;
    if (!l || !lc) return;
    const dpr = window.devicePixelRatio || 1;
    if (lc.width !== TAM_LUPA * dpr) { lc.width = TAM_LUPA * dpr; lc.height = TAM_LUPA * dpr; }
    const c = lc.getContext('2d');
    // Radio de la zona ampliada, en píxeles del vídeo.
    const r = (TAM_LUPA / 2 / AUMENTO) * (dv.w / cv.getBoundingClientRect().width);
    c.fillStyle = '#000';
    c.fillRect(0, 0, lc.width, lc.height);
    c.drawImage(video, l.vx - r, l.vy - r, 2 * r, 2 * r, 0, 0, lc.width, lc.height);
    const f = cv.width / dv.w; // del vídeo al lienzo de dibujo
    c.drawImage(cv, (l.vx - r) * f, (l.vy - r) * f, 2 * r * f, 2 * r * f, 0, 0, lc.width, lc.height);
    // Cruz central: ahí se colocará el punto.
    const m = lc.width / 2;
    c.strokeStyle = '#fff';
    c.lineWidth = 1.5 * dpr;
    c.beginPath();
    c.moveTo(m - 14 * dpr, m); c.lineTo(m - 4 * dpr, m);
    c.moveTo(m + 4 * dpr, m); c.lineTo(m + 14 * dpr, m);
    c.moveTo(m, m - 14 * dpr); c.lineTo(m, m - 4 * dpr);
    c.moveTo(m, m + 4 * dpr); c.lineTo(m, m + 14 * dpr);
    c.stroke();
  };
  const moverLupa = (e) => {
    if (e.pointerType !== 'touch') return;
    const r = escenarioRef.current.getBoundingClientRect();
    const [vx, vy] = aVideo(e);
    setLupa({ sx: e.clientX - r.left, sy: e.clientY - r.top, vx, vy });
  };

  // --- Conversión de coordenadas de pantalla a píxeles del vídeo ---
  const aVideo = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    const { w, h } = vivo.current.dimVideo;
    return [((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h];
  };
  // Píxeles de vídeo que equivalen a un píxel de pantalla (para tolerancias).
  const pxVideoPorPxPantalla = () => {
    const r = canvasRef.current.getBoundingClientRect();
    return vivo.current.dimVideo.w / r.width;
  };

  // --- Zoom alrededor de un punto de la pantalla ---
  const zoomEn = (clientX, clientY, nuevaEscala, base = vivo.current.zoom) => {
    const s2 = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, nuevaEscala));
    if (s2 === 1) return setZoom({ escala: 1, x: 0, y: 0 });
    const r = escenarioRef.current.getBoundingClientRect();
    const { left, top } = vivo.current.caja;
    const px = clientX - r.left - left, py = clientY - r.top - top;
    const lx = (px - base.x) / base.escala, ly = (py - base.y) / base.escala;
    setZoom({ escala: s2, x: px - lx * s2, y: py - ly * s2 });
  };

  // Rueda del ratón = zoom (se registra a mano para poder bloquear el scroll de la página).
  useEffect(() => {
    const el = escenarioRef.current;
    if (!el) return;
    const rueda = (e) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0015);
      zoomEn(e.clientX, e.clientY, vivo.current.zoom.escala * factor);
    };
    el.addEventListener('wheel', rueda, { passive: false });
    return () => el.removeEventListener('wheel', rueda);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Busca la anotación visible más alta bajo el puntero.
  const anotacionBajo = (x, y) => {
    const ctx = canvasRef.current.getContext('2d');
    const { w, h } = vivo.current.dimVideo;
    const k = factorEscala(w, h);
    const t = videoRef.current.currentTime;
    const tol = 10 * pxVideoPorPxPantalla();
    const lista = vivo.current.anotaciones;
    for (let i = lista.length - 1; i >= 0; i--) {
      const a = lista[i];
      if (esVisible(a, t) && tocaAnotacion(ctx, a, k, x, y, tol)) return a;
    }
    return null;
  };

  // --- Eventos de puntero (ratón, dedo o lápiz) ---
  const alPulsar = (e) => {
    const cv = canvasRef.current;
    cv.setPointerCapture(e.pointerId);
    punterosRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Dos dedos: pellizco para zoom (cancela lo que se estuviera dibujando).
    if (punterosRef.current.size === 2) {
      trazoRef.current = null;
      arrastreRef.current = null;
      const [p1, p2] = [...punterosRef.current.values()];
      gestoRef.current = {
        tipo: 'pellizco',
        dist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
        medio: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
        zoom: { ...vivo.current.zoom },
      };
      return;
    }
    if (punterosRef.current.size > 2) return;

    // Desplazar: herramienta "mover", botón central o botón derecho.
    if (herramienta === 'mover' || e.button === 1 || e.button === 2) {
      gestoRef.current = { tipo: 'desplazar', inicio: { x: e.clientX, y: e.clientY }, zoom: { ...vivo.current.zoom } };
      return;
    }

    const [x, y] = aVideo(e);

    if (herramienta === 'borrar') {
      const a = anotacionBajo(x, y);
      if (a) onBorrar(a.id);
      gestoRef.current = { tipo: 'borrar' }; // seguir borrando al arrastrar
      return;
    }

    if (herramienta === 'seleccionar') {
      // ¿Se ha pulsado sobre un asa (punto) del dibujo seleccionado? Entonces se mueve solo ese punto.
      const sel = vivo.current.anotaciones.find((a) => a.id === vivo.current.seleccion);
      if (sel && TIPOS_CON_PUNTOS.includes(sel.tipo) && esVisible(sel, videoRef.current.currentTime)) {
        const tol = 16 * pxVideoPorPxPantalla();
        const indice = sel.puntos.findIndex((q) => Math.hypot(q[0] - x, q[1] - y) <= tol);
        if (indice >= 0) {
          arrastreRef.current = { id: sel.id, indice, origen: [x, y], original: sel.puntos, puntos: sel.puntos };
          moverLupa(e);
          return;
        }
      }
      const a = anotacionBajo(x, y);
      onSeleccionar(a ? a.id : null);
      if (a && a.tipo !== 'trayectoria') arrastreRef.current = { id: a.id, origen: [x, y], original: a.puntos, puntos: a.puntos };
      return;
    }

    if (herramienta === 'angulo') {
      // Si no hay un ángulo a medias y se toca un punto del ángulo seleccionado, se ajusta ese punto.
      const sel = vivo.current.anotaciones.find((a) => a.id === vivo.current.seleccion);
      if (!anguloRef.current && sel && TIPOS_CON_PUNTOS.includes(sel.tipo) && esVisible(sel, videoRef.current.currentTime)) {
        const tol = 22 * pxVideoPorPxPantalla();
        const indice = sel.puntos.findIndex((q) => Math.hypot(q[0] - x, q[1] - y) <= tol);
        if (indice >= 0) {
          arrastreRef.current = { id: sel.id, indice, origen: [x, y], original: sel.puntos, puntos: sel.puntos };
          moverLupa(e);
          return;
        }
      }
      // El punto se coloca al LEVANTAR el dedo: mientras se mantiene pulsado, la lupa ayuda a afinar.
      if (anguloRef.current) anguloRef.current.provisional = [x, y];
      moverLupa(e);
      return;
    }

    // Marcar la barra: el punto se elige al levantar el dedo (con lupa para afinar).
    if (herramienta === 'barra') { moverLupa(e); return; }

    // Texto y líneas de referencia se crean al soltar.
    if (herramienta === 'texto' || HERRAMIENTAS_CLIC.includes(herramienta)) return;
    if (herramienta === 'inclinacion' || herramienta === 'overstride') moverLupa(e);

    if (HERRAMIENTAS_DIBUJO.includes(herramienta)) {
      const t = videoRef.current.currentTime;
      trazoRef.current = {
        id: uid(),
        tipo: herramienta,
        puntos: herramienta === 'libre' ? [[x, y]] : [[x, y], [x, y]],
        color,
        grosor,
        inicio: t,
        fin: null,
        ...(propsNuevas || {}),
      };
    }
  };

  const alMover = (e) => {
    // Vista previa del ángulo mientras se mueve el ratón (sin pulsar).
    if (anguloRef.current && herramienta === 'angulo') anguloRef.current.provisional = aVideo(e);
    if (!punterosRef.current.has(e.pointerId)) return;
    punterosRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gestoRef.current;

    if (g?.tipo === 'pellizco' && punterosRef.current.size >= 2) {
      const [p1, p2] = [...punterosRef.current.values()];
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const medio = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      // Zoom alrededor del punto medio inicial + desplazamiento por el movimiento de los dedos.
      const base = { ...g.zoom, x: g.zoom.x + (medio.x - g.medio.x), y: g.zoom.y + (medio.y - g.medio.y) };
      zoomEn(medio.x, medio.y, (g.zoom.escala * dist) / g.dist, base);
      return;
    }
    if (g?.tipo === 'desplazar') {
      if (g.zoom.escala <= 1) return;
      setZoom({ ...g.zoom, x: g.zoom.x + e.clientX - g.inicio.x, y: g.zoom.y + e.clientY - g.inicio.y });
      return;
    }
    if (g?.tipo === 'borrar') {
      const [x, y] = aVideo(e);
      const a = anotacionBajo(x, y);
      if (a) onBorrar(a.id);
      return;
    }

    const [x, y] = aVideo(e);
    if (lupaRef.current) moverLupa(e);
    const arr = arrastreRef.current;
    if (arr) {
      if (arr.indice != null) {
        // Mover un único punto (asa).
        arr.puntos = arr.original.map((q, i) => (i === arr.indice ? [x, y] : q));
      } else {
        const dx = x - arr.origen[0], dy = y - arr.origen[1];
        arr.puntos = arr.original.map(([px, py]) => [px + dx, py + dy]);
      }
      return;
    }
    const tr = trazoRef.current;
    if (!tr) return;
    if (tr.tipo === 'libre') {
      const ult = tr.puntos[tr.puntos.length - 1];
      if (Math.hypot(x - ult[0], y - ult[1]) > 1.5 * pxVideoPorPxPantalla()) tr.puntos.push([x, y]);
    } else {
      tr.puntos[1] = [x, y];
    }
  };

  const alSoltar = (e) => {
    const eraUnico = punterosRef.current.size === 1;
    punterosRef.current.delete(e.pointerId);
    setLupa(null);
    const g = gestoRef.current;
    if (g) {
      // El gesto termina cuando se levantan todos los dedos.
      if (punterosRef.current.size === 0) gestoRef.current = null;
      return;
    }
    if (!eraUnico) return;

    if (herramienta === 'texto') {
      // Mostrar una casilla de texto donde se ha pulsado.
      const r = escenarioRef.current.getBoundingClientRect();
      setTextoPendiente({
        pantalla: { x: e.clientX - r.left, y: e.clientY - r.top },
        video: aVideo(e),
        inicio: videoRef.current.currentTime,
        valor: '',
      });
      return;
    }

    // Terminar de mover un dibujo o uno de sus puntos.
    const arrPrevio = arrastreRef.current;
    if (arrPrevio) {
      arrastreRef.current = null;
      if (arrPrevio.puntos !== arrPrevio.original) onMover(arrPrevio.id, arrPrevio.puntos);
      return;
    }

    if (herramienta === 'angulo') {
      // Tres toques: extremo, VÉRTICE y otro extremo.
      const punto = aVideo(e);
      if (e.type === 'pointercancel') return;
      if (!anguloRef.current) {
        anguloRef.current = {
          puntos: [],
          provisional: null,
          base: { id: uid(), tipo: 'angulo', color, grosor, inicio: videoRef.current.currentTime, fin: null, ...(propsNuevas || {}) },
        };
      }
      const ang = anguloRef.current;
      if (ang.puntos.length === 0) onSeleccionar(null);
      ang.puntos.push(punto);
      ang.provisional = null;
      setPasoAngulo(ang.puntos.length);
      if (ang.puntos.length === 3) {
        cancelarAngulo();
        onCrear({ ...ang.base, puntos: ang.puntos });
        // Queda seleccionado para poder ajustar sus puntos al momento.
        onSeleccionar(ang.base.id);
      }
      return;
    }

    if (herramienta === 'barra') {
      if (e.type !== 'pointercancel') onPunto?.(aVideo(e));
      return;
    }

    if (HERRAMIENTAS_CLIC.includes(herramienta)) {
      onCrear({ id: uid(), tipo: herramienta, puntos: [aVideo(e)], color, grosor, inicio: videoRef.current.currentTime, fin: null, ...(propsNuevas || {}) });
      return;
    }

    const arr = arrastreRef.current;
    if (arr) {
      arrastreRef.current = null;
      if (arr.puntos !== arr.original) onMover(arr.id, arr.puntos);
      return;
    }

    const tr = trazoRef.current;
    trazoRef.current = null;
    if (!tr) return;
    // Descartar figuras demasiado pequeñas (clic accidental), salvo puntos a mano alzada.
    if (tr.tipo !== 'libre') {
      const [a0, a1] = tr.puntos;
      if (Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) < 4 * pxVideoPorPxPantalla()) return;
    }
    onCrear(tr);
  };

  // --- Eventos del vídeo ---
  const alCargarMetadatos = () => {
    const v = videoRef.current;
    if (!v.videoWidth || !v.videoHeight) {
      onErrorVideo('sin-imagen');
      return;
    }
    setDimVideo({ w: v.videoWidth, h: v.videoHeight });
    onVideoListo();
  };

  // Confirmar el texto escrito en la casilla.
  const confirmarTexto = () => {
    const tp = textoPendiente;
    setTextoPendiente(null);
    if (!tp || !tp.valor.trim()) return;
    onCrear({
      id: uid(), tipo: 'texto', puntos: [tp.video], texto: tp.valor.trim(),
      tamano: 14 + grosor * 3, color, grosor, inicio: tp.inicio, fin: null,
    });
  };

  // Pista en pantalla, paso a paso, mientras se mide.
  const PASOS_ANGULO = [
    'Ángulo · paso 1 de 3: toca un extremo (p. ej. cadera)',
    'Paso 2 de 3: toca el VÉRTICE, la articulación (p. ej. rodilla)',
    'Paso 3 de 3: toca el otro extremo (p. ej. tobillo)',
  ];
  let pistaAngulo = herramienta === 'angulo'
    ? PASOS_ANGULO[pasoAngulo]
    : herramienta === 'inclinacion'
      ? 'Inclinación: arrastra a lo largo del tronco o la tibia (se mide respecto a la vertical)'
      : herramienta === 'overstride'
        ? 'Overstriding: en el contacto inicial, arrastra de la cadera al talón'
        : null;
  let consejo = herramienta === 'angulo'
    ? (pasoAngulo === 0 && seleccion ? 'Puedes arrastrar los puntos blancos del último ángulo para ajustarlo.' : 'Mantén el dedo y desliza para afinar con la lupa; el punto se pone al levantarlo.')
    : null;
  let consejoSiempre = herramienta === 'angulo' && pasoAngulo === 0 && !!seleccion;
  // Midiendo con una plantilla de carrera: su nombre y sus indicaciones mandan.
  if (plantilla && plantilla.herramienta === herramienta) {
    pistaAngulo = `${plantilla.nombre}${plantilla.lado ? ` (${plantilla.lado === 'izq' ? 'izquierda' : 'derecha'})` : ''}`
      + (herramienta === 'angulo' ? ` · paso ${pasoAngulo + 1} de 3` : '');
    consejo = plantilla.ayuda;
    consejoSiempre = true;
  }
  const puedeCancelar = pasoAngulo > 0 || !!plantilla;
  const cancelar = () => { cancelarAngulo(); onCancelarPlantilla?.(); };

  const cursor = {
    mover: zoom.escala > 1 ? 'grab' : 'default',
    seleccionar: 'default',
    borrar: 'not-allowed',
    texto: 'text',
  }[herramienta] || 'crosshair';

  return (
    <>
    {/* Pista de la herramienta: franja encima del vídeo para no tapar la imagen. */}
    {pistaAngulo && (
      <div className="pista-herramienta">
        <div>
          <strong>{pistaAngulo}</strong>
          {consejo && <div className={consejoSiempre ? 'consejo' : 'consejo solo-tactil'}>{consejo}</div>}
        </div>
        {/* El botón ocupa siempre su sitio (aunque esté oculto) para que el vídeo no se mueva entre toques. */}
        <button onClick={cancelar} style={{ visibility: puedeCancelar ? 'visible' : 'hidden' }}>Cancelar</button>
      </div>
    )}
    <div className="escenario" ref={escenarioRef} onContextMenu={(e) => e.preventDefault()}>
      <div
        className="lienzo"
        style={{
          width: caja.w, height: caja.h, left: caja.left, top: caja.top,
          transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.escala})`,
        }}
      >
        <video
          ref={videoRef}
          src={url}
          playsInline
          preload="auto"
          onLoadedMetadata={alCargarMetadatos}
          onError={() => onErrorVideo('formato')}
        />
        <canvas
          ref={canvasRef}
          style={{ cursor }}
          onPointerDown={alPulsar}
          onPointerMove={alMover}
          onPointerUp={alSoltar}
          onPointerCancel={alSoltar}
        />
      </div>
      {textoPendiente && (
        <input
          className="casilla-texto"
          autoFocus
          style={{ left: textoPendiente.pantalla.x, top: textoPendiente.pantalla.y, color }}
          placeholder="Escribe y pulsa Intro"
          value={textoPendiente.valor}
          onChange={(e) => setTextoPendiente({ ...textoPendiente, valor: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') confirmarTexto();
            if (e.key === 'Escape') setTextoPendiente(null);
          }}
          onBlur={confirmarTexto}
        />
      )}
      {lupa && (
        <canvas
          ref={lupaCanvasRef}
          className="lupa"
          style={{
            left: lupa.sx - TAM_LUPA / 2,
            // Encima del dedo; si no cabe, debajo.
            top: lupa.sy - TAM_LUPA - 50 < 0 ? lupa.sy + 50 : lupa.sy - TAM_LUPA - 50,
            width: TAM_LUPA, height: TAM_LUPA,
          }}
        />
      )}
      {zoom.escala > 1 && (
        <button className="chip-zoom" onClick={() => setZoom({ escala: 1, x: 0, y: 0 })} title="Quitar zoom (0)">
          {zoom.escala.toFixed(1)}× · Quitar zoom
        </button>
      )}
    </div>
    </>
  );
}

/** Cuadrícula de casillas cuadradas; n = casillas en el lado corto del vídeo. */
function dibujarCuadricula(ctx, dv, n, k) {
  const paso = Math.min(dv.w, dv.h) / n;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = Math.max(1, 1.2 * k);
  ctx.beginPath();
  // Centrada: una línea pasa siempre por el centro del vídeo.
  const x0 = (dv.w / 2) % paso, y0 = (dv.h / 2) % paso;
  for (let x = x0; x <= dv.w; x += paso) { ctx.moveTo(x, 0); ctx.lineTo(x, dv.h); }
  for (let y = y0; y <= dv.h; y += paso) { ctx.moveTo(0, y); ctx.lineTo(dv.w, y); }
  ctx.stroke();
  ctx.restore();
}
