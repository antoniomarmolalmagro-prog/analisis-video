// Guardado temporal en el navegador (localStorage).
// Sirve para no perder el trabajo si se cierra la pestaña. En la Fase 3 se
// añadirá el guardado real en la carpeta del ordenador.

const PREFIJO = 'analisis-video:';

/** Clave única para un vídeo, basada en su nombre, tamaño y fecha. */
export function claveVideo(file) {
  return `${PREFIJO}${file.name}|${file.size}|${file.lastModified}`;
}

export function cargarAnalisis(clave) {
  try {
    const txt = localStorage.getItem(clave);
    return txt ? JSON.parse(txt) : null;
  } catch {
    return null;
  }
}

export function guardarAnalisis(clave, datos) {
  try {
    localStorage.setItem(clave, JSON.stringify({ ...datos, guardado: new Date().toISOString() }));
    return true;
  } catch {
    return false; // Almacenamiento lleno o bloqueado: no es grave.
  }
}

// ---- Etiquetas rápidas (editables por el entrenador) ----
const CLAVE_ETIQUETAS = PREFIJO + 'etiquetas';

export const ETIQUETAS_POR_DEFECTO = [
  'Valgo de rodilla',
  'Pérdida de neutralidad lumbar',
  'Barra alejada del cuerpo',
  'Falta de profundidad',
  'Talones levantados',
  'Codos abiertos',
  'Pérdida de tensión',
  'Rebote',
  'Bien ejecutado',
];

export function cargarEtiquetas() {
  try {
    const lista = JSON.parse(localStorage.getItem(CLAVE_ETIQUETAS));
    return Array.isArray(lista) ? lista : ETIQUETAS_POR_DEFECTO;
  } catch {
    return ETIQUETAS_POR_DEFECTO;
  }
}

export function guardarEtiquetas(lista) {
  try {
    localStorage.setItem(CLAVE_ETIQUETAS, JSON.stringify(lista));
  } catch { /* sin efecto */ }
}
