// Controles del reproductor: play/pausa, fotograma a fotograma, velocidades, bucle y línea de tiempo.
import React, { useRef } from 'react';
import { formatTime } from '../lib/time.js';

export const VELOCIDADES = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2];

const COLOR_PRIORIDAD = { principal: '#e5484d', secundaria: '#f5a524', positivo: '#30a46c' };

export default function Controls({
  tiempo, duracion, reproduciendo, velocidad, fps,
  entrada, salida, bucle,
  notas, anotaciones, eventos = [],
  onPlay, onPaso, onSaltar, onIr, onVelocidad,
  onMarcarEntrada, onMarcarSalida, onBucle, onQuitarBucle, onRecortar,
}) {
  return (
    <div className="controles">
      <LineaTiempo
        tiempo={tiempo} duracion={duracion} entrada={entrada} salida={salida} bucle={bucle}
        notas={notas} anotaciones={anotaciones} eventos={eventos} onIr={onIr}
      />

      <div className="fila-controles">
        <div className="grupo">
          <button className="btn-ctrl" onClick={() => onSaltar(-1)} title="Retroceder 1 s (Mayús + ←)">−1s</button>
          <button className="btn-ctrl" onClick={() => onPaso(-1)} title="Fotograma anterior (←)">⏮︎</button>
          <button className="btn-ctrl btn-play" onClick={onPlay} title="Reproducir / pausa (Espacio)">
            {reproduciendo ? '❚❚' : '▶'}
          </button>
          <button className="btn-ctrl" onClick={() => onPaso(1)} title="Fotograma siguiente (→)">⏭︎</button>
          <button className="btn-ctrl" onClick={() => onSaltar(1)} title="Avanzar 1 s (Mayús + →)">+1s</button>
        </div>

        <div className="tiempo-texto" title={`≈ ${Math.round(fps)} fotogramas por segundo`}>
          {formatTime(tiempo, 2)} <span className="tenue">/ {formatTime(duracion, 1)}</span>
        </div>

        <div className="grupo velocidades" role="group" aria-label="Velocidad">
          {VELOCIDADES.map((v) => (
            <button
              key={v}
              className={'btn-vel' + (v === velocidad ? ' activo' : '')}
              onClick={() => onVelocidad(v)}
              title="Velocidad (teclas + y −)"
            >
              {String(v).replace('.', ',')}×
            </button>
          ))}
        </div>

        <div className="grupo">
          <button className="btn-ctrl" onClick={onMarcarEntrada} title="Marcar entrada del bucle aquí (I)">
            [ {entrada != null ? formatTime(entrada) : 'Entrada'}
          </button>
          <button className="btn-ctrl" onClick={onMarcarSalida} title="Marcar salida del bucle aquí (O)">
            {salida != null ? formatTime(salida) : 'Salida'} ]
          </button>
          <button
            className={'btn-ctrl' + (bucle ? ' activo' : '')}
            onClick={onBucle}
            title="Activar / desactivar bucle (B)"
          >
            ⟲ Bucle
          </button>
          {(entrada != null || salida != null) && (
            <button className="btn-ctrl" onClick={onQuitarBucle} title="Quitar marcas del bucle">✕</button>
          )}
          {onRecortar && (
            <button className="btn-ctrl" onClick={onRecortar} title="Recortar el vídeo: conservar solo el tramo entre [ y ]">
              ✂ Recortar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Barra de tiempo con marcas de notas, dibujos y del tramo en bucle. Se puede pulsar y arrastrar. */
function LineaTiempo({ tiempo, duracion, entrada, salida, bucle, notas, anotaciones, eventos, onIr }) {
  const ref = useRef(null);
  const arrastrando = useRef(false);
  const pct = (t) => (duracion ? Math.max(0, Math.min(100, (t / duracion) * 100)) : 0);

  const irA = (e) => {
    const r = ref.current.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    onIr(f * duracion);
  };

  const ini = entrada ?? 0;
  const fin = salida ?? duracion;

  return (
    <div
      className="linea-tiempo"
      ref={ref}
      onPointerDown={(e) => { arrastrando.current = true; e.currentTarget.setPointerCapture(e.pointerId); irA(e); }}
      onPointerMove={(e) => arrastrando.current && irA(e)}
      onPointerUp={() => { arrastrando.current = false; }}
      onPointerCancel={() => { arrastrando.current = false; }}
    >
      <div className="lt-pista" />
      {(entrada != null || salida != null) && (
        <div
          className={'lt-bucle' + (bucle ? ' activo' : '')}
          style={{ left: pct(ini) + '%', width: pct(fin) - pct(ini) + '%' }}
        />
      )}
      <div className="lt-progreso" style={{ width: pct(tiempo) + '%' }} />
      {anotaciones.map((a) => (
        <div key={a.id} className="lt-marca-dibujo" style={{ left: pct(a.inicio) + '%', background: a.color }} />
      ))}
      {notas.map((n) => (
        <div
          key={n.id}
          className="lt-marca-nota"
          style={{ left: pct(n.tiempo) + '%', background: COLOR_PRIORIDAD[n.prioridad] }}
          title={n.texto}
        />
      ))}
      {/* Marcas de carrera: contacto (abajo) y despegue (arriba). Azul = pie izquierdo, naranja = derecho. */}
      {eventos.map((e) => (
        <div
          key={e.id}
          className={`lt-evento ${e.lado} ${e.tipo}`}
          style={{ left: pct(e.t) + '%' }}
          title={`${e.tipo === 'contacto' ? 'Contacto' : 'Despegue'} ${e.lado === 'izq' ? 'izquierdo' : 'derecho'}`}
        />
      ))}
      <div className="lt-cabezal" style={{ left: pct(tiempo) + '%' }} />
    </div>
  );
}
