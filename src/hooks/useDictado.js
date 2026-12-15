// Dictado: convierte la voz en texto con el reconocimiento de voz del navegador.
// Nota: en Chrome y Edge el audio lo procesa el servicio de voz del propio navegador (en internet).
import { useCallback, useEffect, useRef, useState } from 'react';

export function useDictado(alTexto) {
  const Reconocedor = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const [escuchando, setEscuchando] = useState(false);
  const [error, setError] = useState(null);
  const rec = useRef(null);
  const cb = useRef(alTexto);
  cb.current = alTexto;

  const empezar = useCallback(() => {
    if (!Reconocedor) return;
    setError(null);
    const r = new Reconocedor();
    r.lang = 'es-ES';
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) cb.current(e.results[i][0].transcript.trim());
      }
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed') setError('Permite el micrófono para usar el dictado.');
      else if (e.error !== 'no-speech' && e.error !== 'aborted') setError('El dictado ha fallado. Prueba de nuevo.');
    };
    r.onend = () => setEscuchando(false);
    try {
      r.start();
      rec.current = r;
      setEscuchando(true);
    } catch {
      setError('No se ha podido iniciar el dictado.');
    }
  }, [Reconocedor]);

  const parar = useCallback(() => {
    rec.current?.stop();
    setEscuchando(false);
  }, []);

  useEffect(() => () => rec.current?.abort(), []);

  return { disponible: !!Reconocedor, escuchando, error, empezar, parar };
}
