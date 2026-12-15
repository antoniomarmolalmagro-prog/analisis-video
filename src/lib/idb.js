// Base de datos interna del navegador (IndexedDB), compartida por toda la app.
// Almacenes: 'audios' (notas de voz) y 'ajustes' (por ejemplo, la carpeta elegida).

const BD = 'analisis-video';
const VERSION = 2;

let promesa = null;
export function abrirBD() {
  if (!promesa) {
    promesa = new Promise((resolver, rechazar) => {
      const pet = indexedDB.open(BD, VERSION);
      pet.onupgradeneeded = () => {
        const bd = pet.result;
        if (!bd.objectStoreNames.contains('audios')) bd.createObjectStore('audios');
        if (!bd.objectStoreNames.contains('ajustes')) bd.createObjectStore('ajustes');
      };
      pet.onsuccess = () => resolver(pet.result);
      pet.onerror = () => { promesa = null; rechazar(pet.error); };
    });
  }
  return promesa;
}

export async function leer(almacen, clave) {
  const bd = await abrirBD();
  return new Promise((resolver) => {
    const pet = bd.transaction(almacen).objectStore(almacen).get(clave);
    pet.onsuccess = () => resolver(pet.result ?? null);
    pet.onerror = () => resolver(null);
  });
}

export async function escribir(almacen, clave, valor) {
  const bd = await abrirBD();
  return new Promise((resolver, rechazar) => {
    const tx = bd.transaction(almacen, 'readwrite');
    tx.objectStore(almacen).put(valor, clave);
    tx.oncomplete = () => resolver();
    tx.onerror = () => rechazar(tx.error);
  });
}

export async function borrar(almacen, clave) {
  const bd = await abrirBD();
  return new Promise((resolver) => {
    const tx = bd.transaction(almacen, 'readwrite');
    tx.objectStore(almacen).delete(clave);
    tx.oncomplete = () => resolver();
    tx.onerror = () => resolver();
  });
}
