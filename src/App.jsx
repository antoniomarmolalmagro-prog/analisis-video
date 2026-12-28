// Componente principal: une el reproductor, las herramientas de dibujo y las notas.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import VideoStage from './components/VideoStage.jsx';
import Controls, { VELOCIDADES } from './components/Controls.jsx';
import Toolbar, { HERRAMIENTAS } from './components/Toolbar.jsx';
import NotesPanel from './components/NotesPanel.jsx';
import AnnotationsPanel from './components/AnnotationsPanel.jsx';
import Ayuda from './components/Ayuda.jsx';
import Comparar from './components/Comparar.jsx';
import CarreraPanel from './components/CarreraPanel.jsx';
import Inicio from './components/Inicio.jsx';
import FichaCliente from './components/FichaCliente.jsx';
import { abrirAnalisis, guardarAnalisisCarpeta, cambiarVideoAnalisis, listarAnalisis } from './lib/carpeta.js';
import Recortar from './components/Recortar.jsx';
import { recortarDoc } from './lib/recortar.js';
import { descargar } from './lib/exportar.js';
import EsqueletoPanel from './components/EsqueletoPanel.jsx';
import {
  detectarEsqueleto, anotacionEsqueleto, ladoMasVisible, muestrasConPersona, puntosDe, muestraEn,
  valorMedida, anotacionDeMedida, medidaPorId, ladoApoyado, esqueletoAJSON, esqueletoDeJSON, recortarEsqueleto,
} from './lib/esqueleto.js';
import { leerEsqueletoCarpeta, guardarEsqueletoCarpeta } from './lib/carpeta.js';
import { leer as leerBD, escribir as escribirBD, borrar as borrarBD } from './lib/idb.js';
import Exportar, { guardarODescargar, nombreBase } from './components/Exportar.jsx';
import { useRevision } from './hooks/useRevision.js';
import BarraPanel from './components/BarraPanel.jsx';
import SaltoPanel from './components/SaltoPanel.jsx';
import { SALTO_VACIO, detectarSaltos, esEjercicioSalto, calcularSaltos } from './lib/salto.js';
import { BARRA_VACIA, seguirBarra, analizarBarra, trayectoriaDe, claveEjercicio } from './lib/barra.js';
import { uid } from './lib/time.js';
import { CARRERA_VACIA, ETIQUETAS_CARRERA_POR_DEFECTO, calcularCarrera } from './lib/carrera.js';
import { detectarContactos, oscilacionVertical } from './lib/contactos.js';
import { useHistorial } from './hooks/useHistorial.js';
import {
  cargarAnalisis, guardarAnalisis, claveVideo, cargarEtiquetas, guardarEtiquetas,
} from './lib/storage.js';

// Documento del análisis: tipo ('fuerza' | 'carrera'), dibujos, notas y datos de carrera.
const DOC_VACIO = { tipo: 'fuerza', anotaciones: [], notas: [], carrera: CARRERA_VACIA, barra: BARRA_VACIA, salto: SALTO_VACIO };
const FPS_OPCIONES = [24, 25, 30, 50, 60, 120, 240];
// Completa documentos guardados con versiones anteriores (sin tipo o sin datos de carrera).
const normalizar = (d) => ({
  ...DOC_VACIO, ...d,
  carrera: { ...CARRERA_VACIA, ...(d?.carrera || {}) },
  barra: { ...BARRA_VACIA, ...(d?.barra || {}) },
  salto: { ...SALTO_VACIO, ...(d?.salto || {}) },
});

export default function App() {
  // ---------- Vídeo ----------
  const videoRef = useRef(null);
  const [archivo, setArchivo] = useState(null);
  const [url, setUrl] = useState(null);
  const [errorVideo, setErrorVideo] = useState(null);
  const [tiempo, setTiempo] = useState(0);
  const [duracion, setDuracion] = useState(0);
  const [reproduciendo, setReproduciendo] = useState(false);
  const [velocidad, setVelocidad] = useState(1);
  const [fpsAuto, setFpsAuto] = useState(30);
  const [fpsManual, setFpsManual] = useState(null); // null = automático
  const fps = fpsManual || fpsAuto;

  // ---------- Bucle ----------
  const [entrada, setEntrada] = useState(null);
  const [salida, setSalida] = useState(null);
  const [bucle, setBucle] = useState(false);

  // ---------- Zoom ----------
  const [zoom, setZoom] = useState({ escala: 1, x: 0, y: 0 });

  // ---------- Dibujo ----------
  const [herramienta, setHerramienta] = useState('flecha');
  const [color, setColor] = useState('#ff3b30');
  const [grosor, setGrosor] = useState(4);
  const [seleccion, setSeleccion] = useState(null);
  const [duracionDefecto, setDuracionDefecto] = useState(null); // null = hasta que lo borre
  const [cuadricula, setCuadricula] = useState(0); // 0 = sin cuadrícula
  // Cada pulsación cambia la cuadrícula: gruesa → fina → sin cuadrícula.
  const alternarCuadricula = useCallback(() => setCuadricula((c) => (c === 0 ? 4 : c === 4 ? 8 : 0)), []);

  // ---------- Documento (dibujos + notas) con deshacer/rehacer ----------
  const { doc, cambiar, deshacer, rehacer, reiniciar, puedeDeshacer, puedeRehacer } = useHistorial(DOC_VACIO);

  // ---------- Esqueleto automático (Fase 7) ----------
  // Se guarda aparte del documento (ocupa bastante): en el navegador y, si hay carpeta, en esqueleto.json.
  const [esqueleto, setEsqueleto] = useState(null);
  const [verEsqueleto, setVerEsqueleto] = useState(true);
  const [ladoEsqueleto, setLadoEsqueleto] = useState('auto'); // 'auto' | 'izq' | 'dcha'
  const ladoAuto = useMemo(() => (esqueleto ? ladoMasVisible(esqueleto) : 'izq'), [esqueleto]);
  const ladoEf = ladoEsqueleto === 'auto' ? ladoAuto : ladoEsqueleto;
  // Lo que se pinta: los dibujos y, delante, el esqueleto (que no forma parte del análisis guardado).
  const anotacionesVista = useMemo(
    () => (esqueleto && verEsqueleto ? [anotacionEsqueleto(esqueleto, ladoEf), ...doc.anotaciones] : doc.anotaciones),
    [esqueleto, verEsqueleto, ladoEf, doc.anotaciones],
  );
  const docVista = useMemo(() => ({ ...doc, anotaciones: anotacionesVista }), [doc, anotacionesVista]);

  // ---------- Interfaz ----------
  const [pestaña, setPestaña] = useState('notas');
  const [etiquetas, setEtiquetasEstado] = useState(() => cargarEtiquetas('fuerza'));
  const [etiquetasCarrera, setEtiquetasCarreraEstado] = useState(() => cargarEtiquetas('carrera', ETIQUETAS_CARRERA_POR_DEFECTO));
  const [plantillaActiva, setPlantillaActiva] = useState(null); // medida de carrera en curso
  const [aviso, setAviso] = useState(null);
  const [verAyuda, setVerAyuda] = useState(false);
  const [comparando, setComparando] = useState(false);
  const [arrastrandoArchivo, setArrastrandoArchivo] = useState(false);
  // ---------- Clientes y carpeta (Fase 3) ----------
  const [cliente, setCliente] = useState(null); // ficha de cliente abierta
  const [analisisCarpeta, setAnalisisCarpeta] = useState(null); // análisis abierto desde la carpeta
  const [estadoGuardado, setEstadoGuardado] = useState(null); // 'guardando' | 'guardado' | 'error'
  // ---------- Exportar y grabar revisión (Fase 4) ----------
  const [verExportar, setVerExportar] = useState(false);
  const [verRecortar, setVerRecortar] = useState(false);
  const textareaNotaRef = useRef(null);
  const inputArchivoRef = useRef(null);

  const setEtiquetas = (lista) => { setEtiquetasEstado(lista); guardarEtiquetas(lista, 'fuerza'); };
  const setEtiquetasCarrera = (lista) => { setEtiquetasCarreraEstado(lista); guardarEtiquetas(lista, 'carrera'); };
  const mostrarAviso = useCallback((texto) => {
    setAviso(texto);
    clearTimeout(mostrarAviso.t);
    mostrarAviso.t = setTimeout(() => setAviso(null), 3500);
  }, []);

  // Grabar revisión: necesita siempre los dibujos y notas actuales.
  const datosRevision = useRef(null);
  datosRevision.current = { anotaciones: anotacionesVista, notas: doc.notas };
  const revision = useRevision({ videoRef, datosRef: datosRevision });
  const grabando = revision.estado === 'grabando';
  useEffect(() => { if (revision.error) { mostrarAviso(revision.error); revision.setError(null); } }, [revision.error, mostrarAviso]);
  const empezarRevision = async () => {
    setVerExportar(false);
    videoRef.current?.pause();
    await revision.iniciar();
  };
  const detenerRevision = async () => {
    const r = await revision.detener();
    if (!r) return;
    const g = await guardarODescargar(analisisCarpeta, `${nombreBase(analisisCarpeta, archivo)}_revision.${r.extension}`, r.blob, { unico: true });
    mostrarAviso('Revisión terminada. ' + g.texto);
  };

  // =====================================================================
  // Abrir un vídeo
  // =====================================================================
  // opciones.datos = contenido de analisis.json cuando el vídeo viene de la carpeta de un cliente.
  const abrirArchivo = (file, opciones = {}) => {
    if (!file) return;
    const { datos = null, analisis = null } = opciones;
    setAnalisisCarpeta(analisis);
    setEstadoGuardado(null);
    if (url) URL.revokeObjectURL(url);
    setArchivo(file);
    setUrl(URL.createObjectURL(file));
    setErrorVideo(null);
    setTiempo(0);
    setDuracion(0);
    setReproduciendo(false);
    setZoom({ escala: 1, x: 0, y: 0 });
    setSeleccion(null);
    setFpsAuto(30);
    setFpsManual(null);
    muestrasFps.current = [];
    // Recuperar el trabajo anterior sobre este mismo vídeo, si lo hay.
    const previo = cargarAnalisis(claveVideo(file));
    // Si viene de la carpeta, manda la carpeta... salvo que la copia del navegador sea más reciente
    // (por ejemplo, si se cerró la pestaña antes de que terminara de guardarse en la carpeta).
    const fechaCarpeta = datos ? datos.actualizado || datos.creado || '' : '';
    const usarNavegador = previo?.doc && (!datos || (previo.guardado || '') > fechaCarpeta);
    const fuente = usarNavegador ? previo : datos;
    if (fuente?.doc) {
      reiniciar(normalizar(fuente.doc));
      setEntrada(fuente.entrada ?? null);
      setSalida(fuente.salida ?? null);
      if (!datos) mostrarAviso('Se ha recuperado el trabajo anterior sobre este vídeo.');
    } else {
      reiniciar(DOC_VACIO);
      setEntrada(null);
      setSalida(null);
    }
    setBucle(false);
    // Lo que acaba de leerse de la carpeta no hace falta volver a escribirlo.
    ultimoGuardado.current = datos && !usarNavegador ? JSON.stringify({ doc: normalizar(datos.doc), entrada: datos.entrada ?? null, salida: datos.salida ?? null }) : null;
    if (datos) {
      const d = normalizar(fuente?.doc || DOC_VACIO);
      setPestaña(d.tipo === 'carrera' ? 'carrera' : d.salto.eventos.length || esEjercicioSalto(analisis?.ejercicio) ? 'salto' : 'notas');
    }
  };

  // Abrir un análisis guardado en la carpeta de un cliente.
  const abrirDesdeCarpeta = async (a) => {
    try {
      const { archivo: f, datos } = await abrirAnalisis(a);
      abrirArchivo(f, { datos, analisis: a });
    } catch (e) {
      mostrarAviso(e?.message || 'No se ha podido abrir el análisis.');
    }
  };

  // Guardado automático en el navegador (medio segundo después del último cambio).
  useEffect(() => {
    if (!archivo) return;
    const t = setTimeout(() => guardarAnalisis(claveVideo(archivo), { doc, entrada, salida }), 500);
    return () => clearTimeout(t);
  }, [archivo, doc, entrada, salida]);
  // Y al cerrar o recargar la página, guardado inmediato para no perder el último cambio.
  const paraGuardar = useRef(null);
  paraGuardar.current = archivo ? { clave: claveVideo(archivo), datos: { doc, entrada, salida } } : null;
  useEffect(() => {
    const alSalir = () => paraGuardar.current && guardarAnalisis(paraGuardar.current.clave, paraGuardar.current.datos);
    window.addEventListener('pagehide', alSalir);
    return () => window.removeEventListener('pagehide', alSalir);
  }, []);

  // Guardado automático en la carpeta del cliente (1 s después del último cambio).
  // Los guardados van en fila, uno detrás de otro, para que nunca se pisen.
  const colaGuardado = useRef(Promise.resolve());
  const ultimoGuardado = useRef(null);
  const guardarEnCarpeta = useCallback((a, datos) => {
    const texto = JSON.stringify(datos);
    if (texto === ultimoGuardado.current) return colaGuardado.current;
    ultimoGuardado.current = texto;
    setEstadoGuardado('guardando');
    colaGuardado.current = colaGuardado.current
      .then(() => guardarAnalisisCarpeta(a, datos.doc, datos.entrada, datos.salida))
      .then(() => setEstadoGuardado('guardado'))
      .catch(() => { ultimoGuardado.current = null; setEstadoGuardado('error'); });
    return colaGuardado.current;
  }, []);
  useEffect(() => {
    if (!analisisCarpeta || !archivo) return;
    const t = setTimeout(() => guardarEnCarpeta(analisisCarpeta, { doc, entrada, salida }), 1000);
    return () => clearTimeout(t);
  }, [analisisCarpeta, archivo, doc, entrada, salida, guardarEnCarpeta]);

  // Recortar: pasar a trabajar con el vídeo recortado, con los dibujos y notas movidos a su sitio.
  const aplicarRecorte = async ({ blob, desde, hasta, avisos }) => {
    const { doc: nuevoDoc } = recortarDoc(doc, desde, hasta);
    const base = (archivo?.name || 'video').replace(/\.[^.]+$/, '').replace(/_recortado(_\d+)?$/, '');
    const nombre = `${base}_recortado.mp4`;
    const fpsElegidos = fpsManual; // si se eligieron a mano, se mantienen
    const esqRecortado = esqueleto ? recortarEsqueleto(esqueleto, desde, hasta) : null;
    let texto;
    if (analisisCarpeta) {
      await colaGuardado.current; // que termine cualquier guardado pendiente
      const datos = await cambiarVideoAnalisis(analisisCarpeta, nombre, blob, nuevoDoc);
      await guardarEsqueletoCarpeta(analisisCarpeta, esqRecortado ? esqueletoAJSON(esqRecortado) : null).catch(() => {});
      const nuevo = await (await analisisCarpeta.dir.getFileHandle(datos.video)).getFile();
      abrirArchivo(nuevo, { datos, analisis: { ...analisisCarpeta, ...datos } });
      texto = `Vídeo recortado. El original sigue en la carpeta del análisis («${datos.videoOriginal}»).`;
    } else {
      const nuevo = new File([blob], nombre, { type: 'video/mp4', lastModified: Date.now() });
      guardarAnalisis(claveVideo(nuevo), { doc: nuevoDoc, entrada: null, salida: null });
      if (esqRecortado) await escribirBD('esqueletos', claveVideo(nuevo), esqRecortado).catch(() => {});
      abrirArchivo(nuevo);
      descargar(blob, nombre);
      texto = `Vídeo recortado y descargado como «${nombre}».`;
    }
    setFpsManual(fpsElegidos);
    setPerdidoEn(null);
    setVerRecortar(false);
    mostrarAviso([texto, ...avisos].join(' '));
  };

  // =====================================================================
  // Esqueleto automático (Fase 7)
  // =====================================================================
  const [detectando, setDetectando] = useState(null); // { progreso, fase } mientras trabaja la IA
  const cancelarDeteccion = useRef(false);
  const claveActual = useRef(null);
  claveActual.current = archivo ? claveVideo(archivo) : null;

  // Al abrir un vídeo, recuperar su esqueleto si ya se detectó antes.
  useEffect(() => {
    setEsqueleto(null);
    setLadoEsqueleto('auto');
    if (!archivo) return;
    let vigente = true;
    (async () => {
      let esq = null;
      if (analisisCarpeta) esq = esqueletoDeJSON(await leerEsqueletoCarpeta(analisisCarpeta));
      if (!esq) esq = await leerBD('esqueletos', claveVideo(archivo)).catch(() => null);
      if (vigente && esq) setEsqueleto(esq);
    })();
    return () => { vigente = false; };
  }, [archivo, analisisCarpeta]);

  const guardarEsqueleto = async (esq, clave, analisis) => {
    try {
      if (esq) await escribirBD('esqueletos', clave, esq);
      else await borrarBD('esqueletos', clave);
      if (analisis) await guardarEsqueletoCarpeta(analisis, esq ? esqueletoAJSON(esq) : null);
    } catch {
      mostrarAviso('No se ha podido guardar el esqueleto (se mantiene mientras el vídeo esté abierto).');
    }
  };

  const detectar = async (soloBucle, silencio = false) => {
    videoRef.current?.pause();
    const clave = claveVideo(archivo), analisis = analisisCarpeta;
    cancelarDeteccion.current = false;
    setDetectando({ progreso: 0, fase: 'cargando' });
    try {
      const esq = await detectarEsqueleto({
        url, fps, ini: soloBucle ? entrada : null, fin: soloBucle ? salida : null,
        alProgresar: (p, fase) => setDetectando({ progreso: p, fase }),
        cancelado: () => cancelarDeteccion.current || claveActual.current !== clave,
      });
      if (!muestrasConPersona(esq)) {
        mostrarAviso('No se ha encontrado a ninguna persona en el vídeo.');
      } else {
        await guardarEsqueleto(esq, clave, analisis);
        if (claveActual.current === clave) {
          setEsqueleto(esq);
          setLadoEsqueleto('auto');
          setVerEsqueleto(true);
          if (!silencio) mostrarAviso('Esqueleto detectado.');
          setDetectando(null);
          return esq;
        }
      }
    } catch (e) {
      if (e?.name !== 'AbortError') mostrarAviso('No se ha podido detectar el esqueleto. ' + (e?.message || ''));
    }
    setDetectando(null);
    return null;
  };

  const borrarEsqueleto = () => {
    if (!window.confirm('¿Borrar el esqueleto detectado? Las medidas que hayas fijado se conservan.')) return;
    setEsqueleto(null);
    guardarEsqueleto(null, claveVideo(archivo), analisisCarpeta);
  };

  // «Fijar»: convierte la medida del momento actual en un dibujo normal.
  const fijarMedida = (m, lado) => {
    const t = videoRef.current?.currentTime ?? 0;
    const pts = puntosDe(esqueleto, muestraEn(esqueleto, t));
    if (!pts) { mostrarAviso('En este momento no hay esqueleto.'); return; }
    const a = anotacionDeMedida(m, pts, lado, {
      id: uid(), inicio: t, fin: duracionDefecto == null ? null : t + duracionDefecto, color, grosor, esCarrera: doc.tipo === 'carrera',
    });
    cambiar((d) => ({ ...d, anotaciones: [...d.anotaciones, a] }));
    mostrarAviso(`${m.nombre} fijada en ${a.inicio.toFixed(2).replace('.', ',')} s. Puedes ajustar sus puntos con «Mover».`);
  };

  // Carrera: medir overstriding, tibia y rodilla en cada contacto marcado.
  // Medidas de overstriding, tibia y rodilla en cada contacto (sin repetir las que ya estén).
  const medidasDeContactos = (esq, eventos, anotaciones) => {
    const contactos = eventos.filter((e) => e.tipo === 'contacto');
    const medidas = ['overstride', 'tibia', 'rodillaContacto'].map(medidaPorId);
    const nuevas = [];
    let sinDatos = 0, repetidas = 0;
    for (const e of contactos) {
      const pts = puntosDe(esq, muestraEn(esq, e.t));
      // Se mide la pierna apoyada (la más baja), y se anota con el pie del contacto.
      const pierna = pts ? ladoApoyado(pts) : e.lado;
      for (const m of medidas) {
        const r = valorMedida(m, pts, pierna);
        if (!r || r.dudoso) { sinDatos++; continue; }
        const ya = anotaciones.some((a) => a.plantilla === m.plantilla && a.lado === e.lado && Math.abs(a.inicio - e.t) < 0.02);
        if (ya) { repetidas++; continue; }
        nuevas.push(anotacionDeMedida(m, pts, pierna, {
          id: uid(), inicio: e.t, fin: duracionDefecto == null ? null : e.t + duracionDefecto, color, grosor, esCarrera: true, ladoEtiqueta: e.lado,
        }));
      }
    }
    const partes = [`${nuevas.length} medidas nuevas`];
    if (sinDatos) partes.push(`${sinDatos} sin esqueleto fiable en ese momento`);
    if (repetidas) partes.push(`${repetidas} ya estaban medidas`);
    return { nuevas, texto: partes.join(' · ') + (nuevas.length ? '. Las ves en «Carrera» y en «Dibujos».' : '') };
  };
  const medirContactos = () => {
    const { nuevas, texto } = medidasDeContactos(esqueleto, doc.carrera.eventos, doc.anotaciones);
    if (nuevas.length) cambiar((d) => ({ ...d, anotaciones: [...d.anotaciones, ...nuevas] }));
    mostrarAviso(texto);
  };

  // Carrera automática: esqueleto (si falta) → contactos y despegues → medidas en cada contacto.
  // Solo se sustituyen las marcas que puso la app; las que marcaste tú se conservan.
  const [analizandoCarrera, setAnalizandoCarrera] = useState(false);
  const [avisosAuto, setAvisosAuto] = useState(null); // { avisos, factorSugerido } del último análisis automático
  const analizarCarreraAuto = async () => {
    if (analizandoCarrera || detectando) return;
    const manuales = doc.carrera.eventos.filter((e) => !e.auto);
    if (manuales.length && !window.confirm(`Tienes ${manuales.length} marcas puestas a mano. Se conservan y se añaden las de la app; si se solapan, borra las que sobren. ¿Seguir?`)) return;
    setAnalizandoCarrera(true);
    try {
      const hayBucle = entrada != null && salida != null;
      let esq = esqueleto;
      if (!esq) {
        mostrarAviso('Paso 1 de 2: detectando el esqueleto…');
        esq = await detectar(hayBucle, true);
        if (!esq) return;
      }
      const r = detectarContactos(esq, {
        factorLento: doc.carrera.factorLento, ini: hayBucle ? entrada : null, fin: hayBucle ? salida : null,
      });
      setAvisosAuto({ avisos: r.avisos, factorSugerido: r.factorSugerido });
      if (!r.eventos.length) { mostrarAviso(r.avisos[0] || 'No se han encontrado apoyos.'); return; }
      const eventos = [...manuales, ...r.eventos].sort((a, b) => a.t - b.t);
      // Las medidas automáticas anteriores (de contactos automáticos) se rehacen.
      const tiemposAuto = doc.carrera.eventos.filter((e) => e.auto && e.tipo === 'contacto').map((e) => e.t);
      const medidasAuto = ['overstride', 'tibia', 'rodillaContacto'];
      const nC = r.eventos.filter((e) => e.tipo === 'contacto').length;
      const anotaciones = doc.anotaciones.filter((a) => !(medidasAuto.includes(a.plantilla) && tiemposAuto.some((t) => Math.abs(a.inicio - t) < 0.02)));
      const med = doc.carrera.vista === 'lateral' ? medidasDeContactos(esq, eventos, anotaciones) : null;
      cambiar((d) => ({
        ...d,
        carrera: { ...d.carrera, eventos },
        anotaciones: med ? [...anotaciones, ...med.nuevas] : anotaciones,
      }));
      mostrarAviso(`${nC} contactos detectados. ` + (med ? med.texto : 'Revisa las marcas en la lista de eventos.'));
      setVerEsqueleto(true);
    } finally {
      setAnalizandoCarrera(false);
    }
  };
  // Oscilación vertical (cm) con la altura del atleta.
  const oscilacion = useMemo(
    () => (esqueleto && doc.tipo === 'carrera' ? oscilacionVertical(esqueleto, doc.carrera.eventos, doc.carrera.altura) : null),
    [esqueleto, doc.tipo, doc.carrera.eventos, doc.carrera.altura],
  );

  // Cerrar el vídeo y volver a la ficha del cliente (o al inicio), guardando antes lo pendiente.
  const cerrarVideo = async () => {
    videoRef.current?.pause();
    if (grabando) await detenerRevision();
    if (archivo) guardarAnalisis(claveVideo(archivo), { doc, entrada, salida });
    if (analisisCarpeta) await guardarEnCarpeta(analisisCarpeta, { doc, entrada, salida });
    if (url) URL.revokeObjectURL(url);
    setUrl(null);
    setArchivo(null);
    setAnalisisCarpeta(null);
    setEstadoGuardado(null);
    setPlantillaActiva(null);
    setComparando(false);
  };

  // =====================================================================
  // Reproducción
  // =====================================================================
  const video = () => videoRef.current;

  const playPausa = useCallback(() => {
    const v = video();
    if (!v || errorVideo) return;
    if (v.paused) {
      // Si el bucle está activo y estamos fuera del tramo, empezar desde la entrada.
      if (bucle) {
        const ini = entrada ?? 0, fin = salida ?? v.duration;
        if (v.currentTime < ini || v.currentTime >= fin - 0.01) v.currentTime = ini;
      }
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [bucle, entrada, salida, errorVideo]);

  const pausar = useCallback(() => video()?.pause(), []);

  const ir = useCallback((t) => {
    const v = video();
    if (!v || !Number.isFinite(v.duration)) return;
    v.currentTime = Math.max(0, Math.min(v.duration, t));
    objetivoPaso.current = null;
    setTiempo(v.currentTime);
  }, []);

  // Avanzar / retroceder un fotograma. Se apunta al centro del fotograma para que
  // el navegador muestre exactamente el que toca.
  const objetivoPaso = useRef(null);
  const paso = useCallback((dir) => {
    const v = video();
    if (!v) return;
    v.pause();
    const actual = v.seeking && objetivoPaso.current != null ? objetivoPaso.current : v.currentTime;
    const indice = Math.floor(actual * fps + 0.01) + dir;
    const destino = Math.max(0, Math.min(v.duration - 0.001, (indice + 0.5) / fps));
    objetivoPaso.current = destino;
    v.currentTime = destino;
    setTiempo(destino);
  }, [fps]);

  const saltar = useCallback((seg) => ir((video()?.currentTime || 0) + seg), [ir]);

  const cambiarVelocidad = useCallback((v) => {
    setVelocidad(v);
    if (video()) video().playbackRate = v;
  }, []);

  const velocidadRelativa = useCallback((dir) => {
    const i = VELOCIDADES.indexOf(velocidad);
    const j = Math.max(0, Math.min(VELOCIDADES.length - 1, (i < 0 ? 4 : i) + dir));
    cambiarVelocidad(VELOCIDADES[j]);
    mostrarAviso(`Velocidad ${String(VELOCIDADES[j]).replace('.', ',')}×`);
  }, [velocidad, cambiarVelocidad, mostrarAviso]);

  // Bucle de actualización: tiempo en pantalla + control del bucle entrada/salida.
  const vivo = useRef({});
  vivo.current = { bucle, entrada, salida };
  useEffect(() => {
    let id;
    let ultimo = -1;
    const tick = () => {
      id = requestAnimationFrame(tick);
      const v = videoRef.current;
      if (!v) return;
      const { bucle: b, entrada: e, salida: s } = vivo.current;
      if (b && !v.paused) {
        const ini = e ?? 0, fin = s ?? v.duration;
        if (fin > ini && v.currentTime >= fin) v.currentTime = ini;
      }
      if (Math.abs(v.currentTime - ultimo) > 0.005) {
        ultimo = v.currentTime;
        setTiempo(v.currentTime);
      }
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, []);

  // Estimar los fotogramas por segundo del vídeo mientras se reproduce.
  const muestrasFps = useRef([]);
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !url || !('requestVideoFrameCallback' in HTMLVideoElement.prototype)) return;
    let anterior = null;
    let activo = true;
    const cb = (_ahora, meta) => {
      if (!activo) return;
      if (anterior && meta.presentedFrames === anterior.presentedFrames + 1) {
        const d = meta.mediaTime - anterior.mediaTime;
        if (d > 0.002 && d < 0.2) muestrasFps.current.push(d);
        if (muestrasFps.current.length >= 8) {
          const minimo = Math.min(...muestrasFps.current.slice(-60));
          const estimado = 1 / minimo;
          // Redondear al valor estándar más cercano.
          const cercano = FPS_OPCIONES.reduce((a, b) => (Math.abs(b - estimado) < Math.abs(a - estimado) ? b : a));
          setFpsAuto(cercano);
        }
      }
      anterior = meta;
      v.requestVideoFrameCallback(cb);
    };
    v.requestVideoFrameCallback(cb);
    return () => { activo = false; };
  }, [url]);

  // =====================================================================
  // Bucle (entrada / salida)
  // =====================================================================
  const marcarEntrada = useCallback(() => {
    const t = video()?.currentTime ?? 0;
    setEntrada(t);
    if (salida != null && salida <= t) setSalida(null);
    mostrarAviso('Entrada del bucle marcada');
  }, [salida, mostrarAviso]);

  const marcarSalida = useCallback(() => {
    const t = video()?.currentTime ?? 0;
    setSalida(t);
    if (entrada != null && entrada >= t) setEntrada(null);
    setBucle(true);
    mostrarAviso('Salida del bucle marcada: bucle activado');
  }, [entrada, mostrarAviso]);

  const alternarBucle = useCallback(() => {
    setBucle((b) => {
      mostrarAviso(b ? 'Bucle desactivado' : 'Bucle activado');
      return !b;
    });
  }, [mostrarAviso]);

  // =====================================================================
  // Dibujos y notas
  // =====================================================================
  const crearAnotacion = useCallback((a) => {
    const fin = duracionDefecto == null ? null : a.inicio + duracionDefecto;
    // Una nueva medida del disco sustituye a la anterior.
    cambiar((d) => ({
      ...d,
      anotaciones: [...(a.plantilla === 'calibracion' ? d.anotaciones.filter((x) => x.plantilla !== 'calibracion') : d.anotaciones), { ...a, fin }],
    }));
    // Si era una medida de carrera, se termina la plantilla y se vuelve al panel de carrera.
    if (a.plantilla) {
      setPlantillaActiva(null);
      mostrarAviso(`Medida guardada: ${a.etiqueta}`);
    }
  }, [cambiar, duracionDefecto, mostrarAviso]);

  // --- Carrera ---
  const esCarrera = doc.tipo === 'carrera';
  const setCarrera = useCallback((f) => cambiar((d) => ({ ...d, carrera: f(d.carrera) })), [cambiar]);
  const cambiarTipo = (tipo) => {
    cambiar((d) => ({ ...d, tipo }));
    setPestaña(tipo === 'carrera' ? 'carrera' : 'notas');
    setPlantillaActiva(null);
  };
  const usarPlantilla = (p) => {
    setPlantillaActiva(p);
    if (p) {
      setHerramienta(p.herramienta);
      pausar();
      // En el móvil el panel queda debajo del vídeo: subir hasta el vídeo para medir.
      if (window.innerWidth <= 900) document.querySelector('.zona-video')?.scrollIntoView({ behavior: 'smooth' });
    }
  };
  // Propiedades que llevará la próxima anotación si se está midiendo con una plantilla.
  const propsPlantilla = plantillaActiva
    ? { plantilla: plantillaActiva.id, etiqueta: plantillaActiva.corto, lado: plantillaActiva.lado || undefined, ...(plantillaActiva.referencia ? { referencia: plantillaActiva.referencia } : {}) }
    : null;
  const marcarEvento = useCallback((tipo, lado) => {
    const t = videoRef.current?.currentTime ?? 0;
    setCarrera((c) => ({ ...c, eventos: [...c.eventos, { id: Math.random().toString(36).slice(2), t, tipo, lado }] }));
    mostrarAviso(`${tipo === 'contacto' ? 'Contacto' : 'Despegue'} pie ${lado === 'izq' ? 'izquierdo' : 'derecho'}`);
  }, [setCarrera, mostrarAviso]);

  // --- Barra (Fase 5) ---
  const setBarra = useCallback((f) => cambiar((d) => ({ ...d, barra: f(d.barra) })), [cambiar]);
  const [seguimiento, setSeguimiento] = useState(null); // { progreso } mientras se sigue la barra
  const [perdidoEn, setPerdidoEn] = useState(null);
  const continuarRef = useRef(false);
  const cancelarSeguimiento = useRef(false);
  const resultadoBarra = useMemo(() => (doc.tipo === 'fuerza' ? analizarBarra(doc) : null), [doc]);
  // Series anteriores del mismo ejercicio de este cliente (para su velocidad mínima y su RIR).
  const [referenciasBarra, setReferenciasBarra] = useState(null);
  useEffect(() => {
    setReferenciasBarra(null);
    if (!cliente || !analisisCarpeta) return;
    let vivo = true;
    const ej = claveEjercicio(analisisCarpeta.ejercicio);
    listarAnalisis(cliente).then((lista) => {
      if (!vivo) return;
      setReferenciasBarra(lista
        .filter((a) => a.carpeta !== analisisCarpeta.carpeta && claveEjercicio(a.ejercicio) === ej && a.resumen?.barra)
        .map((a) => ({ fecha: a.fecha, carpeta: a.carpeta, ...a.resumen.barra })));
    }).catch(() => vivo && setReferenciasBarra([]));
    return () => { vivo = false; };
  }, [cliente, analisisCarpeta]);

  // --- Salto ---
  const setSalto = useCallback((f) => cambiar((d) => ({ ...d, salto: f(d.salto) })), [cambiar]);
  const resultadoSalto = useMemo(() => (doc.tipo !== 'carrera' && doc.salto.eventos.length ? calcularSaltos(doc.salto) : null), [doc]);
  const marcarSalto = useCallback((tipo) => {
    const t = videoRef.current?.currentTime ?? 0;
    setSalto((s) => ({ ...s, eventos: [...s.eventos, { id: uid(), t, tipo }] }));
    mostrarAviso(tipo === 'despegue' ? 'Despegue' : 'Aterrizaje');
  }, [setSalto, mostrarAviso]);
  const [analizandoSalto, setAnalizandoSalto] = useState(false);
  const [avisosSalto, setAvisosSalto] = useState(null);
  const detectarSaltosAuto = async () => {
    if (analizandoSalto || detectando) return;
    const manuales = doc.salto.eventos.filter((e) => !e.auto);
    if (manuales.length && !window.confirm(`Tienes ${manuales.length} marcas puestas a mano. Se conservan y se añaden las de la app. ¿Seguir?`)) return;
    setAnalizandoSalto(true);
    try {
      const hayBucle = entrada != null && salida != null;
      let esq = esqueleto;
      if (!esq) {
        mostrarAviso('Detectando el esqueleto…');
        esq = await detectar(hayBucle, true);
        if (!esq) return;
      }
      const r = detectarSaltos(esq, {
        factorLento: doc.salto.factorLento, ini: hayBucle ? entrada : null, fin: hayBucle ? salida : null, unipodal: doc.salto.tipo === 'unipodal', reactivo: doc.salto.tipo === 'reactivo',
      });
      setAvisosSalto(r.avisos);
      setSalto((s) => ({ ...s, eventos: [...manuales, ...r.eventos].sort((a, b) => a.t - b.t) }));
      mostrarAviso(`${r.eventos.length / 2} saltos detectados. Revisa las marcas.`);
    } finally {
      setAnalizandoSalto(false);
    }
  };
  // Tests de salto anteriores del cliente (para comparar y detectar fatiga).
  const [historialSalto, setHistorialSalto] = useState(null);
  useEffect(() => {
    setHistorialSalto(null);
    if (!cliente || !analisisCarpeta) return;
    let vivo = true;
    listarAnalisis(cliente).then((lista) => {
      if (vivo) setHistorialSalto(lista.filter((a) => a.carpeta !== analisisCarpeta.carpeta && a.resumen?.salto).map((a) => ({ fecha: a.fecha, ...a.resumen.salto })));
    }).catch(() => vivo && setHistorialSalto([]));
    return () => { vivo = false; };
  }, [cliente, analisisCarpeta]);

  const marcarBarra = (continuar) => {
    continuarRef.current = continuar;
    usarPlantilla({
      id: 'barra', herramienta: 'barra',
      nombre: continuar ? 'Continuar el seguimiento de la barra' : 'Seguir la barra',
      ayuda: 'Toca el centro del extremo de la barra (el centro del disco) o, en poleas y mancuernas, el asa. En el móvil, mantén el dedo para afinar con la lupa.',
    });
  };
  const calibrarDisco = () => {
    if (plantillaActiva?.id === 'calibracion') return setPlantillaActiva(null);
    usarPlantilla({
      id: 'calibracion', herramienta: 'linea', corto: `Referencia ${doc.barra.refCm} cm`,
      nombre: 'Medir la referencia',
      ayuda: `Arrastra de un extremo al otro de lo que vas a medir (${doc.barra.refCm} cm): de un borde del disco al opuesto pasando por el centro, o de un lado al otro del asa.`,
    });
  };
  // Se ha tocado la barra: seguirla desde este fotograma.
  const alTocarBarra = async ([x, y]) => {
    setPlantillaActiva(null);
    setHerramienta('seleccionar');
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    const t0 = v.currentTime;
    const continuar = continuarRef.current;
    cancelarSeguimiento.current = false;
    setPerdidoEn(null);
    setSeguimiento({ progreso: 0 });
    try {
      const r = await seguirBarra({
        url, fps, t0, x, y, tFin: salida ?? v.duration,
        alProgresar: (p) => setSeguimiento({ progreso: p }),
        cancelado: () => cancelarSeguimiento.current,
      });
      if (r.puntos.length < 3) {
        mostrarAviso('No se ha podido seguir la barra desde aquí. Prueba a tocar justo en el centro del disco o del asa.');
      } else {
        cambiar((d) => {
          const previa = trayectoriaDe(d.anotaciones);
          let puntos = r.puntos, tiempos = r.tiempos;
          if (continuar && previa) {
            // Se conserva lo anterior hasta este momento y se añade lo nuevo.
            const n = previa.tiempos.findIndex((tt) => tt >= t0 - 0.001);
            const corte = n < 0 ? previa.tiempos.length : n;
            puntos = [...previa.puntos.slice(0, corte), ...r.puntos];
            tiempos = [...previa.tiempos.slice(0, corte), ...r.tiempos];
          }
          const nueva = {
            id: previa?.id || uid(), tipo: 'trayectoria', puntos, tiempos,
            color: '#ffcc00', grosor: 3, inicio: 0, fin: null, oculta: previa?.oculta || false,
          };
          return { ...d, anotaciones: [...d.anotaciones.filter((a) => a.tipo !== 'trayectoria'), nueva] };
        });
        setPerdidoEn(r.perdidoEn);
        mostrarAviso(r.perdidoEn != null ? 'Se ha perdido la barra: mira el panel «Barra».' : 'Seguimiento terminado.');
      }
    } catch (e) {
      if (e?.name !== 'AbortError') mostrarAviso('No se ha podido seguir la barra. ' + (e?.message || ''));
    }
    setSeguimiento(null);
  };
  const alternarTrayectoria = () => cambiar((d) => ({
    ...d, anotaciones: d.anotaciones.map((a) => (a.tipo === 'trayectoria' ? { ...a, oculta: !a.oculta } : a)),
  }));
  const borrarTrayectoria = () => {
    cambiar((d) => ({ ...d, anotaciones: d.anotaciones.filter((a) => a.tipo !== 'trayectoria') }));
    setPerdidoEn(null);
    mostrarAviso('Seguimiento borrado. Puedes deshacerlo con ↶');
  };

  const borrarAnotacion = useCallback((id) => {
    cambiar((d) => ({ ...d, anotaciones: d.anotaciones.filter((a) => a.id !== id) }));
    setSeleccion((s) => (s === id ? null : s));
  }, [cambiar]);

  const modificarAnotacion = useCallback((id, cambios) => {
    cambiar((d) => ({ ...d, anotaciones: d.anotaciones.map((a) => (a.id === id ? { ...a, ...cambios } : a)) }));
  }, [cambiar]);

  // Cambiar color/grosor con un dibujo seleccionado lo aplica también a ese dibujo.
  const elegirColor = (c) => { setColor(c); if (seleccion) modificarAnotacion(seleccion, { color: c }); };
  const elegirGrosor = (g) => { setGrosor(g); if (seleccion) modificarAnotacion(seleccion, { grosor: g }); };

  const añadirNota = (n) => {
    cambiar((d) => ({ ...d, notas: [...d.notas, n] }));
    mostrarAviso('Nota añadida');
  };
  const editarNota = (id, cambios) =>
    cambiar((d) => ({ ...d, notas: d.notas.map((n) => (n.id === id ? { ...n, ...cambios } : n)) }));
  const borrarNota = (id) => cambiar((d) => ({ ...d, notas: d.notas.filter((n) => n.id !== id) }));

  // =====================================================================
  // Atajos de teclado
  // =====================================================================
  useEffect(() => {
    const alPulsarTecla = (e) => {
      const etiqueta = e.target.tagName;
      if (etiqueta === 'INPUT' || etiqueta === 'TEXTAREA' || etiqueta === 'SELECT') {
        if (e.key === 'Escape') e.target.blur();
        return;
      }
      if (!url || comparando || verExportar || verRecortar) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const tecla = e.key.toLowerCase();

      if (ctrl && tecla === 'z' && !e.shiftKey) { e.preventDefault(); deshacer(); return; }
      if (ctrl && (tecla === 'y' || (tecla === 'z' && e.shiftKey))) { e.preventDefault(); rehacer(); return; }
      if (ctrl) return;

      switch (e.key) {
        case ' ': e.preventDefault(); playPausa(); return;
        case 'ArrowRight': e.preventDefault(); e.shiftKey ? saltar(1) : paso(1); return;
        case 'ArrowLeft': e.preventDefault(); e.shiftKey ? saltar(-1) : paso(-1); return;
        case '.': paso(1); return;
        case ',': paso(-1); return;
        case '+': velocidadRelativa(1); return;
        case '-': velocidadRelativa(-1); return;
        case 'Home': ir(entrada ?? 0); return;
        case 'Delete':
        case 'Backspace':
          if (seleccion) { e.preventDefault(); borrarAnotacion(seleccion); }
          return;
        case 'Escape': setSeleccion(null); setVerAyuda(false); return;
        case '?': setVerAyuda((v) => !v); return;
        default: break;
      }
      switch (tecla) {
        case 'i': marcarEntrada(); return;
        case 'o': marcarSalida(); return;
        case 'b': alternarBucle(); return;
        case '0': setZoom({ escala: 1, x: 0, y: 0 }); return;
        case 'g': alternarCuadricula(); return;
        case 'z': if (esCarrera) marcarEvento(e.shiftKey ? 'despegue' : 'contacto', 'izq'); else if (pestaña === 'salto') marcarSalto('despegue'); return;
        case 'x': if (esCarrera) marcarEvento(e.shiftKey ? 'despegue' : 'contacto', 'dcha'); else if (pestaña === 'salto') marcarSalto('aterrizaje'); return;
        case 'n': e.preventDefault(); setPestaña('notas'); setTimeout(() => textareaNotaRef.current?.focus(), 0); return;
        default: {
          const h = HERRAMIENTAS.find((x) => x.tecla.toLowerCase() === tecla && (esCarrera || !x.soloCarrera));
          if (h) setHerramienta(h.id);
        }
      }
    };
    window.addEventListener('keydown', alPulsarTecla);
    return () => window.removeEventListener('keydown', alPulsarTecla);
  }, [url, playPausa, paso, saltar, ir, velocidadRelativa, marcarEntrada, marcarSalida, alternarBucle,
    deshacer, rehacer, seleccion, borrarAnotacion, entrada, alternarCuadricula, comparando, esCarrera, marcarEvento, verExportar, verRecortar, pestaña, marcarSalto]);

  // =====================================================================
  // Arrastrar y soltar un archivo sobre la ventana
  // =====================================================================
  const alSoltarArchivo = (e) => {
    e.preventDefault();
    setArrastrandoArchivo(false);
    const f = [...(e.dataTransfer?.files || [])].find((x) => x.type.startsWith('video/') || /\.(mov|mp4|m4v)$/i.test(x.name));
    if (f && !cliente) abrirArchivo(f);
  };

  // =====================================================================
  // Interfaz
  // =====================================================================
  const selectorArchivo = (
    <input
      ref={inputArchivoRef}
      type="file"
      accept="video/*,.mov,.mp4,.m4v"
      hidden
      onChange={(e) => { abrirArchivo(e.target.files[0]); e.target.value = ''; }}
    />
  );

  return (
    <div
      className={'app' + (arrastrandoArchivo ? ' soltando' : '')}
      onDragOver={(e) => { e.preventDefault(); setArrastrandoArchivo(true); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setArrastrandoArchivo(false); }}
      onDrop={alSoltarArchivo}
    >
      {selectorArchivo}

      <header className="cabecera">
        {url && !comparando && (
          <button className="btn-sec" onClick={cerrarVideo}>← {cliente ? 'Ficha' : 'Inicio'}</button>
        )}
        <strong className="titulo">Análisis de vídeo</strong>
        {analisisCarpeta ? (
          <span className="nombre-archivo" title={archivo?.name}>
            {cliente?.nombre} · {analisisCarpeta.ejercicio} · {analisisCarpeta.fecha}
          </span>
        ) : archivo && <span className="nombre-archivo" title={archivo.name}>{archivo.name}</span>}
        {analisisCarpeta && estadoGuardado && (
          <span className={'estado-guardado ' + estadoGuardado} role="status">
            {estadoGuardado === 'guardando' ? 'Guardando…' : estadoGuardado === 'guardado' ? 'Guardado en la carpeta ✓' : '⚠ No se pudo guardar en la carpeta'}
          </span>
        )}
        {url && !comparando && (
          <div className="grupo selector-tipo" role="group" aria-label="Tipo de análisis">
            <button className={'btn-sec' + (!esCarrera ? ' activo-sec' : '')} onClick={() => cambiarTipo('fuerza')}>Fuerza</button>
            <button className={'btn-sec' + (esCarrera ? ' activo-sec' : '')} onClick={() => cambiarTipo('carrera')}>Carrera</button>
          </div>
        )}
        <div className="espacio" />
        {comparando ? (
          <button className="btn-sec" onClick={() => setComparando(false)}>← Volver al análisis</button>
        ) : (
          <>
            {grabando ? (
              <span className="grabando-revision" role="status">
                <span className="punto-rec" /> Grabando revisión {Math.floor(revision.segundos / 60)}:{String(revision.segundos % 60).padStart(2, '0')}
                <button className="btn-primario" onClick={detenerRevision}>■ Detener</button>
              </span>
            ) : url && !errorVideo && (
              <button className="btn-primario" onClick={() => { videoRef.current?.pause(); setVerExportar(true); }}>Exportar</button>
            )}
            {url && !analisisCarpeta && !grabando && <button className="btn-sec solo-escritorio" onClick={() => inputArchivoRef.current.click()}>Abrir otro vídeo</button>}
            {!grabando && <button className="btn-sec" onClick={() => { videoRef.current?.pause(); setComparando(true); }}>Comparar vídeos</button>}
          </>
        )}
        <button className="btn-sec" onClick={() => setVerAyuda(true)} title="Atajos de teclado (?)">Ayuda</button>
      </header>

      {/* El análisis se oculta (sin cerrarse) mientras se comparan vídeos, para no perder su estado. */}
      {comparando && <Comparar archivoActual={archivo} onCerrar={() => setComparando(false)} />}
      {!url ? (
        !comparando && (cliente ? (
          <FichaCliente
            cliente={cliente}
            docVacio={DOC_VACIO}
            onVolver={() => setCliente(null)}
            onAbrirAnalisis={abrirDesdeCarpeta}
            onClienteCambiado={setCliente}
          />
        ) : (
          <Inicio onAbrirCliente={setCliente} onAbrirSuelto={() => inputArchivoRef.current.click()} />
        ))
      ) : (
        <main className="principal" style={comparando ? { display: 'none' } : undefined}>
          <section className="zona-video">
            <Toolbar
              herramienta={herramienta} setHerramienta={setHerramienta}
              color={color} setColor={elegirColor} grosor={grosor} setGrosor={elegirGrosor}
              onDeshacer={deshacer} onRehacer={rehacer} puedeDeshacer={puedeDeshacer} puedeRehacer={puedeRehacer}
              cuadricula={cuadricula} onCuadricula={alternarCuadricula} esCarrera={esCarrera}
            />

            {errorVideo ? (
              <ErrorFormato tipo={errorVideo} archivo={archivo} onAbrir={() => inputArchivoRef.current.click()} />
            ) : (
              <VideoStage
                videoRef={videoRef}
                url={url}
                herramienta={herramienta}
                plantilla={plantillaActiva}
                propsNuevas={propsPlantilla}
                onCancelarPlantilla={() => setPlantillaActiva(null)}
                onPunto={alTocarBarra}
                color={color}
                grosor={grosor}
                anotaciones={anotacionesVista}
                seleccion={seleccion}
                cuadricula={cuadricula}
                zoom={zoom}
                setZoom={setZoom}
                onCrear={crearAnotacion}
                onBorrar={borrarAnotacion}
                onSeleccionar={setSeleccion}
                onMover={(id, puntos) => modificarAnotacion(id, { puntos })}
                onVideoListo={() => {
                  const v = videoRef.current;
                  setDuracion(v.duration);
                  v.playbackRate = velocidad;
                  v.onplay = () => setReproduciendo(true);
                  v.onpause = () => setReproduciendo(false);
                  v.onended = () => setReproduciendo(false);
                  v.ondurationchange = () => setDuracion(v.duration);
                }}
                onErrorVideo={setErrorVideo}
              />
            )}

            <Controls
              tiempo={tiempo} duracion={duracion} reproduciendo={reproduciendo} velocidad={velocidad} fps={fps}
              entrada={entrada} salida={salida} bucle={bucle}
              notas={doc.notas} anotaciones={doc.anotaciones} eventos={esCarrera ? doc.carrera.eventos : []}
              onPlay={playPausa} onPaso={paso} onSaltar={saltar} onIr={ir} onVelocidad={cambiarVelocidad}
              onMarcarEntrada={marcarEntrada} onMarcarSalida={marcarSalida} onBucle={alternarBucle}
              onQuitarBucle={() => { setEntrada(null); setSalida(null); setBucle(false); }}
              onRecortar={grabando || seguimiento ? null : () => { videoRef.current?.pause(); setVerRecortar(true); }}
            />
            {/* Móvil: botones de contacto junto a los controles, para no tener que bajar al panel. */}
            {esCarrera && (
              <div className="barra-eventos-movil">
                <button className="btn-evento izq" onClick={() => marcarEvento('contacto', 'izq')}>Contacto IZQ</button>
                <span className="cadencia-mini">
                  {(() => { const c = calcularCarrera(doc.carrera).cadencia; return c ? `${Math.round(c)} ppm` : `${doc.carrera.eventos.filter((e) => e.tipo === 'contacto').length} contactos`; })()}
                </span>
                <button className="btn-evento dcha" onClick={() => marcarEvento('contacto', 'dcha')}>Contacto DCHO</button>
              </div>
            )}
            <div className="fila-fps tenue">
              Fotogramas por segundo:&nbsp;
              <select value={fpsManual ?? ''} onChange={(e) => setFpsManual(e.target.value ? Number(e.target.value) : null)}>
                <option value="">Automático ({fpsAuto})</option>
                {FPS_OPCIONES.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
              <span className="pista-fps">Si es un vídeo a cámara lenta del iPhone, elige 120 o 240.</span>
            </div>
          </section>

          <aside className="panel-lateral">
            <div className="pestañas">
              {esCarrera && (
                <button className={pestaña === 'carrera' ? 'activo' : ''} onClick={() => setPestaña('carrera')}>
                  Carrera
                </button>
              )}
              <button className={pestaña === 'notas' ? 'activo' : ''} onClick={() => setPestaña('notas')}>
                Notas ({doc.notas.length})
              </button>
              {!esCarrera && (
                <button className={pestaña === 'barra' ? 'activo' : ''} onClick={() => setPestaña('barra')}>
                  Barra{resultadoBarra?.incluidas ? ` · ${resultadoBarra.incluidas}` : ''}
                </button>
              )}
              {!esCarrera && (
                <button className={pestaña === 'salto' ? 'activo' : ''} onClick={() => setPestaña('salto')}>
                  Salto{resultadoSalto?.saltos.length ? ` · ${resultadoSalto.saltos.length}` : ''}
                </button>
              )}
              <button className={pestaña === 'dibujos' ? 'activo' : ''} onClick={() => setPestaña('dibujos')}>
                Dibujos ({doc.anotaciones.length})
              </button>
              <button className={pestaña === 'esqueleto' ? 'activo' : ''} onClick={() => setPestaña('esqueleto')}>
                Esqueleto{esqueleto ? ' ✓' : ''}
              </button>
            </div>
            {pestaña === 'esqueleto' ? (
              <EsqueletoPanel
                esqueleto={esqueleto} detectando={detectando} vista={esCarrera ? doc.carrera.vista : 'fuerza'}
                tiempo={tiempo} entrada={entrada} salida={salida}
                ver={verEsqueleto} setVer={setVerEsqueleto} lado={ladoEsqueleto} setLado={setLadoEsqueleto} ladoAuto={ladoAuto}
                numContactos={doc.carrera.eventos.filter((e) => e.tipo === 'contacto').length}
                onDetectar={detectar} onCancelar={() => { cancelarDeteccion.current = true; }}
                onBorrar={borrarEsqueleto} onIr={ir} onFijar={fijarMedida} onMedirContactos={medirContactos}
              />
            ) : pestaña === 'carrera' && esCarrera ? (
              <CarreraPanel
                carrera={doc.carrera} setCarrera={setCarrera} anotaciones={doc.anotaciones}
                tiempo={tiempo} fps={fps} plantillaActiva={plantillaActiva}
                onUsarPlantilla={usarPlantilla} onIr={ir}
                onSeleccionar={setSeleccion}
                hayEsqueleto={!!esqueleto} analizando={analizandoCarrera || !!detectando} onAnalizarAuto={analizarCarreraAuto}
                avisosAuto={avisosAuto} oscilacion={oscilacion}
                hayBucle={entrada != null && salida != null}
              />
            ) : pestaña === 'barra' && !esCarrera ? (
              <BarraPanel
                barra={doc.barra} setBarra={setBarra} anotaciones={doc.anotaciones} resultado={resultadoBarra}
                seguimiento={seguimiento} perdidoEn={perdidoEn} plantillaActiva={plantillaActiva}
                onMarcar={marcarBarra} onCancelarMarcado={() => setPlantillaActiva(null)}
                onCancelarSeguimiento={() => { cancelarSeguimiento.current = true; }}
                onCalibrar={calibrarDisco} onIr={ir}
                onAlternarTrayectoria={alternarTrayectoria} onBorrarTrayectoria={borrarTrayectoria}
                referencias={referenciasBarra} ejercicio={analisisCarpeta?.ejercicio} nombreCliente={cliente?.nombre}
              />
            ) : pestaña === 'salto' && !esCarrera ? (
              <SaltoPanel
                salto={doc.salto} setSalto={setSalto} tiempo={tiempo} fps={fps} onIr={ir}
                hayEsqueleto={!!esqueleto} analizando={analizandoSalto || !!detectando} onDetectar={detectarSaltosAuto}
                avisosAuto={avisosSalto} historial={historialSalto} nombreCliente={cliente?.nombre}
                hayBucle={entrada != null && salida != null}
              />
            ) : pestaña === 'notas' || ((pestaña === 'barra' || pestaña === 'salto') && esCarrera) ? (
              <NotesPanel
                key={doc.tipo}
                notas={doc.notas} tiempo={tiempo}
                etiquetas={esCarrera ? etiquetasCarrera : etiquetas}
                setEtiquetas={esCarrera ? setEtiquetasCarrera : setEtiquetas}
                etiquetasPorDefecto={esCarrera ? ETIQUETAS_CARRERA_POR_DEFECTO : undefined}
                onAñadir={añadirNota} onEditar={editarNota} onBorrar={borrarNota} onIr={ir}
                onPausar={pausar} textareaRef={textareaNotaRef}
              />
            ) : (
              <AnnotationsPanel
                anotaciones={doc.anotaciones} tiempo={tiempo} seleccion={seleccion}
                duracionDefecto={duracionDefecto} setDuracionDefecto={setDuracionDefecto}
                onSeleccionar={(id) => { setSeleccion(id); setHerramienta('seleccionar'); }}
                onCambiarTiempos={modificarAnotacion}
                onBorrar={borrarAnotacion}
                onBorrarTodo={() => {
                  cambiar((d) => ({ ...d, anotaciones: [] }));
                  setSeleccion(null);
                  mostrarAviso('Dibujos borrados. Puedes deshacerlo con ↶');
                }}
                onIr={ir}
              />
            )}
          </aside>
        </main>
      )}

      {aviso && <div className="aviso" role="status">{aviso}</div>}
      {verAyuda && <Ayuda onCerrar={() => setVerAyuda(false)} />}
      {verRecortar && url && (
        <Recortar
          url={url} fps={fps} duracion={duracion} entrada={entrada} salida={salida} doc={doc}
          enCarpeta={!!analisisCarpeta}
          onCerrar={() => setVerRecortar(false)} onRecortado={aplicarRecorte}
        />
      )}
      {verExportar && url && (
        <Exportar
          url={url} doc={docVista} fps={fps} entrada={entrada} salida={salida}
          archivo={archivo} analisis={analisisCarpeta} cliente={cliente}
          onCerrar={() => setVerExportar(false)} onGrabarRevision={empezarRevision}
        />
      )}
    </div>
  );
}

function ErrorFormato({ tipo, archivo, onAbrir }) {
  const esMov = /\.mov$/i.test(archivo?.name || '');
  return (
    <div className="error-formato">
      <h2>Este navegador no puede mostrar este vídeo</h2>
      <p>
        {tipo === 'sin-imagen'
          ? 'El archivo se abre, pero el navegador no sabe descodificar su imagen.'
          : 'El navegador no reconoce el formato del archivo.'}
        {esMov && ' Casi siempre ocurre con vídeos de iPhone grabados en formato HEVC ("Alta eficiencia").'}
      </p>
      <h3>Soluciones, de más fácil a menos:</h3>
      <ol>
        <li>
          <strong>Windows:</strong> instala desde Microsoft Store la extensión «Extensiones de vídeo HEVC»
          (cuesta 0,99 €), reinicia Chrome/Edge y vuelve a abrir el vídeo.
        </li>
        <li><strong>Mac:</strong> actualiza Chrome a la última versión; en Mac suele funcionar.</li>
        <li>
          Pide al cliente que en el iPhone active <em>Ajustes → Cámara → Formatos → «Más compatible»</em>
          para los próximos vídeos.
        </li>
        <li>
          <strong>Convertirlo con esta misma app en el iPhone:</strong> abre esta web en Safari del iPhone donde está el vídeo,
          cárgalo y pulsa <em>Exportar → «Convertir a formato compatible»</em>. Guarda el resultado o envíalo al ordenador con AirDrop.
        </li>
      </ol>
      <button className="btn-primario" onClick={onAbrir}>Abrir otro vídeo</button>
    </div>
  );
}
