// Historial para DESHACER y REHACER.
// Guarda "fotos" sucesivas del documento (dibujos + notas). Cada cambio crea una foto nueva.
import { useCallback, useState } from 'react';

const MAX_PASOS = 200;

export function useHistorial(inicial) {
  const [h, setH] = useState({ pasado: [], presente: inicial, futuro: [] });

  /** Aplica un cambio. "cambio" puede ser el nuevo valor o una función (anterior) => nuevo. */
  const cambiar = useCallback((cambio) => {
    setH((prev) => {
      const nuevo = typeof cambio === 'function' ? cambio(prev.presente) : cambio;
      if (nuevo === prev.presente) return prev;
      return { pasado: [...prev.pasado, prev.presente].slice(-MAX_PASOS), presente: nuevo, futuro: [] };
    });
  }, []);

  const deshacer = useCallback(() => {
    setH((prev) => {
      if (!prev.pasado.length) return prev;
      return {
        pasado: prev.pasado.slice(0, -1),
        presente: prev.pasado[prev.pasado.length - 1],
        futuro: [prev.presente, ...prev.futuro],
      };
    });
  }, []);

  const rehacer = useCallback(() => {
    setH((prev) => {
      if (!prev.futuro.length) return prev;
      return { pasado: [...prev.pasado, prev.presente], presente: prev.futuro[0], futuro: prev.futuro.slice(1) };
    });
  }, []);

  /** Reinicia el historial (al abrir otro vídeo). */
  const reiniciar = useCallback((valor) => setH({ pasado: [], presente: valor, futuro: [] }), []);

  return {
    doc: h.presente,
    cambiar,
    deshacer,
    rehacer,
    reiniciar,
    puedeDeshacer: h.pasado.length > 0,
    puedeRehacer: h.futuro.length > 0,
  };
}
