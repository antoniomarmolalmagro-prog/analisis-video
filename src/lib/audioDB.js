// Almacén de audios (notas de voz) en el navegador, usando IndexedDB.
// localStorage es demasiado pequeño para audio; IndexedDB admite archivos grandes.
// En la Fase 3 los audios se guardarán además en la carpeta del cliente.

const BD = 'analisis-video';
const ALMACEN = 'audios';

function abrir() {
  return new Promise((resolver, rechazar) => {
    const pet = indexedDB.open(BD, 1);
    pet.onupgradeneeded = () => pet.result.createObjectStore(ALMACEN);
    pet.onsuccess = () => resolver(pet.result);
    pet.onerror = () => rechazar(pet.error);
  });
}

/** Guarda un audio (Blob) con un identificador. */
export async function guardarAudio(id, blob) {
  const bd = await abrir();
  return new Promise((resolver, rechazar) => {
    const tx = bd.transaction(ALMACEN, 'readwrite');
    tx.objectStore(ALMACEN).put(blob, id);
    tx.oncomplete = () => resolver();
    tx.onerror = () => rechazar(tx.error);
  });
}

/** Lee un audio guardado (o null si no existe). */
export async function leerAudio(id) {
  const bd = await abrir();
  return new Promise((resolver) => {
    const pet = bd.transaction(ALMACEN).objectStore(ALMACEN).get(id);
    pet.onsuccess = () => resolver(pet.result || null);
    pet.onerror = () => resolver(null);
  });
}
