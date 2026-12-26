// Acceso a la carpeta de trabajo del ordenador (File System Access API, Chrome/Edge).
//
// Estructura en disco:
//   <carpeta elegida>/
//     <Nombre cliente>/
//       cliente.json                      ← ficha del cliente
//       <AAAA-MM-DD_ejercicio>/
//         analisis.json                   ← dibujos, notas, medidas, datos de carrera y resumen
//         <vídeo original>                ← copia del vídeo
//         audios/<id>.webm|.m4a           ← notas de voz
//         esqueleto.json                  ← esqueleto detectado con IA (Fase 7), si se ha hecho
//
// La carpeta elegida se recuerda en el navegador (IndexedDB). Si el navegador vuelve a pedir
// permiso, basta un clic en «Dar permiso».
import { leer, escribir } from './idb.js';
import { leerAudio, guardarAudio } from './audioDB.js';
import { calcularCarrera } from './carrera.js';
import { medidaOverstride, textoMedida } from './draw.js';
import { resumenBarra } from './barra.js';
import { calcularSaltos } from './salto.js';

export const VERSION_FORMATO = 1;

/** ¿El navegador permite usar carpetas? (Chrome y Edge de ordenador, sí; iPhone/Safari/Firefox, no) */
export const carpetasDisponibles = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

export const EJERCICIOS = [
  'Sentadilla', 'Peso muerto', 'Peso muerto rumano', 'Press banca', 'Press militar',
  'Remo con barra', 'Dominadas', 'Hip thrust', 'Zancada', 'Carrera', 'Salto CMJ', 'Saltos reactivos (RSI)',
];

/** El tipo de análisis que corresponde a un ejercicio. */
export const tipoDeEjercicio = (ej) => (/carrera|correr|running/i.test(ej || '') ? 'carrera' : 'fuerza');

// ---------------------------------------------------------------------------
// Carpeta principal
// ---------------------------------------------------------------------------

/** Devuelve la carpeta recordada (o null) y su estado de permiso: 'granted' | 'prompt' | 'denied'. */
export async function carpetaRecordada() {
  const raiz = await leer('ajustes', 'carpetaRaiz');
  if (!raiz) return { raiz: null, permiso: null };
  let permiso = 'prompt';
  try {
    permiso = await raiz.queryPermission({ mode: 'readwrite' });
  } catch { /* navegador antiguo */ }
  return { raiz, permiso };
}

/** Abre el selector de carpetas del sistema. Debe llamarse desde un clic. */
export async function elegirCarpeta() {
  const raiz = await window.showDirectoryPicker({ id: 'analisis-video', mode: 'readwrite' });
  await escribir('ajustes', 'carpetaRaiz', raiz);
  return raiz;
}

/** Pide de nuevo permiso sobre la carpeta recordada. Debe llamarse desde un clic. */
export async function pedirPermiso(raiz) {
  return (await raiz.requestPermission({ mode: 'readwrite' })) === 'granted';
}

// ---------------------------------------------------------------------------
// Utilidades de archivos
// ---------------------------------------------------------------------------

/** Quita caracteres que no se permiten en nombres de carpeta (Windows/Mac). */
export function nombreSeguro(texto) {
  return String(texto || '')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 80) || 'Sin nombre';
}

async function leerJSON(dir, nombre) {
  try {
    const f = await (await dir.getFileHandle(nombre)).getFile();
    return JSON.parse(await f.text());
  } catch {
    return null;
  }
}

async function escribirArchivo(dir, nombre, contenido) {
  const fh = await dir.getFileHandle(nombre, { create: true });
  const w = await fh.createWritable();
  await w.write(contenido);
  await w.close();
}

const escribirJSON = (dir, nombre, datos) => escribirArchivo(dir, nombre, JSON.stringify(datos, null, 2));

async function existe(dir, nombre) {
  try {
    await dir.getDirectoryHandle(nombre);
    return true;
  } catch {
    try {
      await dir.getFileHandle(nombre);
      return true;
    } catch {
      return false;
    }
  }
}

/** Carpetas dentro de una carpeta (ignorando las ocultas o que empiezan por "_"). */
async function subcarpetas(dir) {
  const lista = [];
  for await (const h of dir.values()) {
    if (h.kind === 'directory' && !h.name.startsWith('.') && !h.name.startsWith('_')) lista.push(h);
  }
  return lista;
}

// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------

/** Lista de clientes: [{ dir, nombre, notas, disciplinas, archivado, creado }] */
export async function listarClientes(raiz) {
  const clientes = [];
  for (const dir of await subcarpetas(raiz)) {
    const ficha = (await leerJSON(dir, 'cliente.json')) || {};
    clientes.push({
      dir,
      carpeta: dir.name,
      nombre: ficha.nombre || dir.name,
      notas: ficha.notas || '',
      disciplinas: ficha.disciplinas || [],
      archivado: !!ficha.archivado,
      creado: ficha.creado || null,
    });
  }
  return clientes.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

/** Crea la carpeta de un cliente nuevo. Si ya existe una con ese nombre, añade un número. */
export async function crearCliente(raiz, { nombre, notas = '', disciplinas = [] }) {
  const base = nombreSeguro(nombre);
  let carpeta = base;
  for (let i = 2; await existe(raiz, carpeta); i++) carpeta = `${base} ${i}`;
  const dir = await raiz.getDirectoryHandle(carpeta, { create: true });
  const ficha = { nombre: nombre.trim(), notas, disciplinas, archivado: false, creado: new Date().toISOString() };
  await escribirJSON(dir, 'cliente.json', ficha);
  return { dir, carpeta, ...ficha };
}

/** Guarda los cambios de la ficha (el nombre de la carpeta no cambia). */
export async function guardarCliente(cliente) {
  const { nombre, notas, disciplinas, archivado, creado } = cliente;
  await escribirJSON(cliente.dir, 'cliente.json', { nombre, notas, disciplinas, archivado, creado });
}

// ---------------------------------------------------------------------------
// Análisis
// ---------------------------------------------------------------------------

/** Fecha de hoy en formato AAAA-MM-DD (hora local). */
export function hoy() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const slug = (t) => nombreSeguro(t).toLowerCase().replace(/\s+/g, '-');

/**
 * Crea la carpeta de un análisis nuevo y copia el vídeo dentro.
 * alProgresar(fraccion) informa del avance de la copia.
 */
export async function crearAnalisis(cliente, { fecha, ejercicio, archivo, doc, alProgresar }) {
  const base = `${fecha}_${slug(ejercicio)}`;
  let carpeta = base;
  for (let i = 2; await existe(cliente.dir, carpeta); i++) carpeta = `${base}_${i}`;
  const dir = await cliente.dir.getDirectoryHandle(carpeta, { create: true });

  // Copia del vídeo original, por trozos, informando del progreso.
  const nombreVideo = nombreSeguro(archivo.name);
  const fh = await dir.getFileHandle(nombreVideo, { create: true });
  const w = await fh.createWritable();
  const lector = archivo.stream().getReader();
  let copiado = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    await w.write(value);
    copiado += value.byteLength;
    alProgresar?.(archivo.size ? copiado / archivo.size : 1);
  }
  await w.close();

  const datos = {
    version: VERSION_FORMATO,
    cliente: cliente.nombre,
    fecha,
    ejercicio,
    video: nombreVideo,
    creado: new Date().toISOString(),
    ...datosParaGuardar(doc, null, null),
  };
  await escribirJSON(dir, 'analisis.json', datos);
  return { dir, carpeta, ...datos };
}

/** Lista los análisis de un cliente (sin el documento completo), del más reciente al más antiguo. */
export async function listarAnalisis(cliente) {
  const lista = [];
  for (const dir of await subcarpetas(cliente.dir)) {
    const datos = await leerJSON(dir, 'analisis.json');
    if (!datos) continue;
    lista.push({ dir, carpeta: dir.name, ...datos });
  }
  return lista.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || b.carpeta.localeCompare(a.carpeta));
}

/** Abre un análisis: devuelve el vídeo (File) y los datos completos. Copia sus notas de voz al navegador. */
export async function abrirAnalisis(analisis) {
  const datos = await leerJSON(analisis.dir, 'analisis.json');
  if (!datos) throw new Error('No se encuentra analisis.json');
  let archivo;
  try {
    archivo = await (await analisis.dir.getFileHandle(datos.video)).getFile();
  } catch {
    throw new Error(`No se encuentra el vídeo «${datos.video}» en la carpeta del análisis.`);
  }
  // Notas de voz: de la carpeta al almacén del navegador (para poder reproducirlas).
  try {
    const audios = await analisis.dir.getDirectoryHandle('audios');
    for await (const h of audios.values()) {
      if (h.kind !== 'file') continue;
      const id = h.name.replace(/\.[^.]+$/, '');
      if (!(await leerAudio(id))) await guardarAudio(id, await h.getFile());
    }
  } catch { /* sin notas de voz */ }
  return { archivo, datos };
}

/** Extensión de archivo para un audio según su tipo. */
const extAudio = (blob) => (/mp4|aac|m4a/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm');

/** Guarda el estado actual del análisis en su carpeta (y las notas de voz nuevas). */
export async function guardarAnalisisCarpeta(analisis, doc, entrada, salida) {
  const previo = (await leerJSON(analisis.dir, 'analisis.json')) || {};
  const datos = { ...previo, ...datosParaGuardar(doc, entrada, salida), actualizado: new Date().toISOString() };
  await escribirJSON(analisis.dir, 'analisis.json', datos);

  // Notas de voz que aún no estén en la carpeta.
  const conAudio = doc.notas.filter((n) => n.audioId);
  if (conAudio.length) {
    const audios = await analisis.dir.getDirectoryHandle('audios', { create: true });
    const presentes = new Set();
    for await (const h of audios.values()) presentes.add(h.name.replace(/\.[^.]+$/, ''));
    for (const n of conAudio) {
      if (presentes.has(n.audioId)) continue;
      const blob = await leerAudio(n.audioId);
      if (blob) await escribirArchivo(audios, `${n.audioId}.${extAudio(blob)}`, blob);
    }
  }
  return datos;
}

/** Lo que se guarda del documento, más un resumen para el historial y la evolución. */
function datosParaGuardar(doc, entrada, salida) {
  return { tipo: doc.tipo, doc, entrada, salida, resumen: resumir(doc) };
}

/** Resumen del análisis: correcciones, etiquetas, cadencia y medidas. */
export function resumir(doc) {
  const notas = doc.notas || [];
  const cuenta = (p) => notas.filter((n) => n.prioridad === p).length;
  const etiquetas = {};
  for (const n of notas) {
    for (const e of n.etiquetas || []) {
      etiquetas[e] = etiquetas[e] || { principal: 0, secundaria: 0, positivo: 0 };
      etiquetas[e][n.prioridad] = (etiquetas[e][n.prioridad] || 0) + 1;
    }
  }
  const resumen = {
    principales: cuenta('principal'),
    secundarias: cuenta('secundaria'),
    positivos: cuenta('positivo'),
    etiquetas,
    medidas: {},
  };
  // Medidas con nombre (plantillas de carrera): media por plantilla.
  const porPlantilla = {};
  for (const a of doc.anotaciones || []) {
    if (!a.plantilla) continue;
    const v = a.tipo === 'overstride' ? medidaOverstride(a)?.pct : parseFloat(textoMedida(a));
    if (v == null || Number.isNaN(v)) continue;
    (porPlantilla[a.plantilla] = porPlantilla[a.plantilla] || { etiqueta: a.etiqueta, valores: [] }).valores.push(v);
  }
  for (const [id, { etiqueta, valores }] of Object.entries(porPlantilla)) {
    resumen.medidas[id] = { etiqueta, media: valores.reduce((s, x) => s + x, 0) / valores.length, n: valores.length };
  }
  const barra = doc.tipo !== 'carrera' ? resumenBarra(doc) : null;
  if (barra) resumen.barra = barra;
  if (doc.tipo !== 'carrera' && doc.salto?.eventos?.length) {
    const s = calcularSaltos(doc.salto).resumen;
    if (s) resumen.salto = s;
  }
  if (doc.tipo === 'carrera' && doc.carrera) {
    const r = calcularCarrera(doc.carrera);
    resumen.cadencia = r.cadencia;
    resumen.contactoMs = r.contacto.total;
  }
  return resumen;
}

/**
 * Guarda un archivo exportado (vídeo, PDF, revisión) dentro de la carpeta del análisis.
 * Con unico=true no sobrescribe: añade _2, _3… al nombre. Devuelve el nombre final.
 */
export async function guardarArchivoAnalisis(analisis, nombre, blob, { unico = false } = {}) {
  let final = nombre;
  if (unico) {
    const punto = nombre.lastIndexOf('.');
    const base = nombre.slice(0, punto), ext = nombre.slice(punto);
    for (let i = 2; await existe(analisis.dir, final); i++) final = `${base}_${i}${ext}`;
  }
  await escribirArchivo(analisis.dir, final, blob);
  return final;
}

/**
 * Recorte: guarda el vídeo recortado en la carpeta del análisis y pasa a usarlo.
 * El vídeo original NO se borra: se queda en la carpeta y su nombre queda anotado en «videoOriginal».
 * Devuelve los datos nuevos de analisis.json.
 */
export async function cambiarVideoAnalisis(analisis, nombre, blob, doc) {
  const final = await guardarArchivoAnalisis(analisis, nombre, blob, { unico: true });
  const previo = (await leerJSON(analisis.dir, 'analisis.json')) || {};
  const datos = {
    ...previo,
    ...datosParaGuardar(doc, null, null),
    video: final,
    videoOriginal: previo.videoOriginal || previo.video,
    actualizado: new Date().toISOString(),
  };
  await escribirJSON(analisis.dir, 'analisis.json', datos);
  return datos;
}

// ---------------------------------------------------------------------------
// Esqueleto (Fase 7): se guarda aparte, en esqueleto.json, porque ocupa más que el resto del análisis.
// ---------------------------------------------------------------------------

/** Lee esqueleto.json del análisis (texto) o null si no hay. */
export async function leerEsqueletoCarpeta(analisis) {
  try {
    return await (await (await analisis.dir.getFileHandle('esqueleto.json')).getFile()).text();
  } catch {
    return null;
  }
}

/** Guarda (texto JSON) o borra (null) el esqueleto del análisis. */
export async function guardarEsqueletoCarpeta(analisis, texto) {
  if (texto == null) {
    try { await analisis.dir.removeEntry('esqueleto.json'); } catch { /* no estaba */ }
    return;
  }
  await escribirArchivo(analisis.dir, 'esqueleto.json', texto);
}
