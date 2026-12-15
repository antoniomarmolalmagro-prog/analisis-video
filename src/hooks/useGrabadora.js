// Grabación de audio con el micrófono (notas de voz).
import { useCallback, useEffect, useRef, useState } from 'react';

/** Elige un formato de audio que el navegador sepa grabar (Chrome: webm; iPhone: mp4). */
function formatoCompatible() {
  const opciones = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac'];
  return opciones.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || '';
}

export function useGrabadora() {
  const [estado, setEstado] = useState('parado'); // 'parado' | 'grabando'
  const [segundos, setSegundos] = useState(0);
  const [error, setError] = useState(null);
  const grabador = useRef(null);
  const trozos = useRef([]);
  const resolverFin = useRef(null);
  const reloj = useRef(null);

  const disponible = typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && !!window.MediaRecorder;

  const empezar = useCallback(async () => {
    setError(null);
    try {
      const flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tipo = formatoCompatible();
      const rec = new MediaRecorder(flujo, tipo ? { mimeType: tipo } : undefined);
      trozos.current = [];
      rec.ondataavailable = (e) => e.data.size && trozos.current.push(e.data);
      rec.onstop = () => {
        flujo.getTracks().forEach((t) => t.stop()); // apagar el micrófono
        const blob = new Blob(trozos.current, { type: rec.mimeType || tipo || 'audio/webm' });
        resolverFin.current?.(blob);
      };
      rec.start(250); // entrega el audio en trozos cada 250 ms (más robusto)
      grabador.current = rec;
      setSegundos(0);
      const inicio = Date.now();
      reloj.current = setInterval(() => setSegundos((Date.now() - inicio) / 1000), 200);
      setEstado('grabando');
    } catch (e) {
      setError(
        e?.name === 'NotAllowedError'
          ? 'El navegador no tiene permiso para usar el micrófono. Pulsa el candado junto a la dirección web y permite el micrófono.'
          : 'No se ha podido acceder al micrófono.',
      );
    }
  }, []);

  /** Para la grabación y devuelve el audio como Blob. */
  const parar = useCallback(() => new Promise((resolver) => {
    clearInterval(reloj.current);
    setEstado('parado');
    if (!grabador.current || grabador.current.state === 'inactive') return resolver(null);
    resolverFin.current = resolver;
    grabador.current.stop();
    grabador.current = null;
  }), []);

  // Si se cierra el componente grabando, apagar el micrófono.
  useEffect(() => () => {
    clearInterval(reloj.current);
    if (grabador.current?.state === 'recording') grabador.current.stop();
  }, []);

  return { disponible, estado, segundos, error, empezar, parar };
}
