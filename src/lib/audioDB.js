// Almacén de audios (notas de voz) en el navegador, usando IndexedDB.
// localStorage es demasiado pequeño para audio; IndexedDB admite archivos grandes.
// Cuando el análisis está en una carpeta de cliente, los audios también se copian allí (ver carpeta.js).
import { leer, escribir } from './idb.js';

/** Guarda un audio (Blob) con un identificador. */
export const guardarAudio = (id, blob) => escribir('audios', id, blob);

/** Lee un audio guardado (o null si no existe). */
export const leerAudio = (id) => leer('audios', id);
