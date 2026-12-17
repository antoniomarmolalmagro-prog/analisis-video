// Ventana "Recortar vídeo": quita lo que sobra al principio y al final.
// El tramo es el del bucle: entrada [ y salida ].
import React, { useRef, useState } from 'react';
import { exportarDisponible } from '../lib/exportar.js';
import { fotogramasDelTramo, recortarDoc, recortarVideo } from '../lib/recortar.js';
import { formatTime } from '../lib/time.js';

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export default function Recortar({ url, fps, duracion, entrada, salida, doc, enCarpeta, onCerrar, onRecortado }) {
  const [progreso, setProgreso] = useState(null);
  const [error, setError] = useState(null);
  const cancelar = useRef(false);
  const ocupado = progreso != null;
  const hayTramo = entrada != null || salida != null;

  const { desde, hasta } = fotogramasDelTramo(entrada, salida, fps, duracion);
  const { quitados } = recortarDoc(doc, desde, hasta);
  const listaQuitados = [
    quitados.notas && plural(quitados.notas, 'nota', 'notas'),
    quitados.dibujos && plural(quitados.dibujos, 'dibujo', 'dibujos'),
    quitados.eventos && plural(quitados.eventos, 'contacto/despegue', 'contactos/despegues'),
  ].filter(Boolean);
  const nada = desde < 0.05 && hasta > duracion - 0.05;

  const empezar = async () => {
    setError(null);
    cancelar.current = false;
    setProgreso(0);
    try {
      const r = await recortarVideo({
        url, fps, ini: entrada, fin: salida,
        alProgresar: setProgreso, cancelado: () => cancelar.current,
      });
      await onRecortado(r);
    } catch (e) {
      if (e?.name !== 'AbortError') setError('No se ha podido recortar el vídeo. ' + (e?.message || ''));
      setProgreso(null);
    }
  };

  return (
    <div className="modal-fondo" onClick={() => !ocupado && onCerrar()}>
      <div className="modal recortar" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Recortar vídeo">
        <div className="fila">
          <h2>Recortar vídeo</h2>
          <button className="btn-sec" onClick={onCerrar} disabled={ocupado}>Cerrar</button>
        </div>
        {error && <p className="error-texto">{error}</p>}

        {!exportarDisponible ? (
          <p className="error-texto">Este navegador no puede crear vídeos. Usa Chrome o Edge actualizados (o Safari 16.4+ en el iPhone).</p>
        ) : !hayTramo || nada ? (
          <>
            <p>Primero marca el tramo que quieres <strong>conservar</strong>:</p>
            <ol className="pasos">
              <li>Ve al momento donde debe empezar y pulsa <strong>[ Entrada</strong> (tecla I).</li>
              <li>Ve al momento donde debe acabar y pulsa <strong>Salida ]</strong> (tecla O).</li>
              <li>Vuelve a pulsar <strong>✂ Recortar</strong>.</li>
            </ol>
            <p className="ayuda">Si solo marcas la entrada, se quita el principio y se conserva hasta el final.</p>
          </>
        ) : (
          <>
            <p className="tramo-recorte">
              Se conserva de <strong>{formatTime(desde, 2)}</strong> a <strong>{formatTime(hasta, 2)}</strong>
              {' '}({formatTime(hasta - desde, 1)} de {formatTime(duracion, 1)}).
            </p>
            <ul className="ayuda lista-recorte">
              <li>Se crea un vídeo nuevo, <strong>sin dibujos</strong>, solo con ese tramo. Conserva la cámara lenta y el sonido.</li>
              <li>Tus dibujos, notas{doc.tipo === 'carrera' ? ', contactos' : ''} la trayectoria de la barra y el esqueleto se mueven para seguir en su sitio.</li>
              {listaQuitados.length > 0 && (
                <li className="aviso-recorte">Se quitará lo que queda fuera del tramo: {listaQuitados.join(', ')}.</li>
              )}
              {enCarpeta ? (
                <li>El vídeo recortado pasa a ser el de este análisis. <strong>El original no se borra</strong>: se queda en la carpeta del análisis.</li>
              ) : (
                <li>Seguirás trabajando con el vídeo recortado y además se descargará (el original no se toca).</li>
              )}
              <li>Tarda más o menos lo que dura el tramo. No se puede deshacer, pero el original sigue ahí.</li>
            </ul>
            {ocupado ? (
              <>
                <div className="progreso">
                  <div style={{ width: `${Math.round(progreso * 100)}%` }} />
                  <span>Recortando… {Math.round(progreso * 100)} %</span>
                </div>
                <button className="btn-sec" onClick={() => { cancelar.current = true; }}>Cancelar</button>
              </>
            ) : (
              <button className="btn-primario" onClick={empezar}>✂ Recortar</button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
