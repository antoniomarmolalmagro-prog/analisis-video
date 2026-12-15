// Lista de dibujos: permite ver y cambiar en qué momento aparece y desaparece cada uno.
import React from 'react';
import { formatTime } from '../lib/time.js';
import { NOMBRES_TIPO, esVisible, textoMedida } from '../lib/draw.js';

export const DURACIONES = [
  { valor: null, nombre: 'Hasta que lo borre' },
  { valor: 1, nombre: '1 segundo' },
  { valor: 2, nombre: '2 segundos' },
  { valor: 3, nombre: '3 segundos' },
  { valor: 5, nombre: '5 segundos' },
];

export default function AnnotationsPanel({
  anotaciones, tiempo, seleccion, duracionDefecto, setDuracionDefecto,
  onSeleccionar, onCambiarTiempos, onBorrar, onBorrarTodo, onIr,
}) {
  const ordenadas = [...anotaciones].sort((a, b) => a.inicio - b.inicio);
  return (
    <div className="panel-dibujos">
      <label className="fila">
        <span>Al dibujar, el dibujo se ve:</span>
        <select
          value={duracionDefecto ?? ''}
          onChange={(e) => setDuracionDefecto(e.target.value === '' ? null : Number(e.target.value))}
        >
          {DURACIONES.map((d) => (
            <option key={d.nombre} value={d.valor ?? ''}>{d.nombre}</option>
          ))}
        </select>
      </label>
      <p className="ayuda">
        Cada dibujo aparece desde el instante en que lo hiciste. Si retrocedes antes de ese momento, no se ve.
      </p>

      <div className="lista">
        {ordenadas.length === 0 && <p className="vacio">Aún no hay dibujos.</p>}
        {ordenadas.map((a) => (
          <div
            key={a.id}
            className={'dibujo' + (a.id === seleccion ? ' seleccionado' : '') + (esVisible(a, tiempo) ? '' : ' oculto')}
            onClick={() => onSeleccionar(a.id)}
          >
            <div className="fila">
              <span className="muestra" style={{ background: a.color }} />
              <strong>
                {a.etiqueta ? `${a.etiqueta}${a.lado ? ` (${a.lado})` : ''}` : NOMBRES_TIPO[a.tipo]}
                {a.tipo === 'texto' ? `: “${a.texto}”` : ''}
                {textoMedida(a) ? `: ${textoMedida(a)}` : ''}
              </strong>
            </div>
            <div className="fila tenue">
              <button className="enlace" onClick={(e) => { e.stopPropagation(); onIr(a.inicio); }}>
                {formatTime(a.inicio)}
              </button>
              →
              {a.fin == null ? (
                <span>hasta que lo borre</span>
              ) : (
                <button className="enlace" onClick={(e) => { e.stopPropagation(); onIr(a.fin); }}>{formatTime(a.fin)}</button>
              )}
            </div>
            <div className="fila acciones" onClick={(e) => e.stopPropagation()}>
              <button className="btn-sec" onClick={() => onCambiarTiempos(a.id, { inicio: Math.min(tiempo, a.fin ?? Infinity) })}>
                Empieza aquí
              </button>
              <button className="btn-sec" onClick={() => onCambiarTiempos(a.id, { fin: Math.max(tiempo, a.inicio) })}>
                Termina aquí
              </button>
              {a.fin != null && (
                <button className="btn-sec" onClick={() => onCambiarTiempos(a.id, { fin: null })}>Sin final</button>
              )}
              <button className="btn-sec peligro" onClick={() => onBorrar(a.id)}>Borrar</button>
            </div>
          </div>
        ))}
      </div>

      {ordenadas.length > 0 && (
        <button
          className="btn-sec peligro"
          onClick={onBorrarTodo}
          title="Se puede deshacer con Ctrl+Z o ↶"
        >
          Borrar todos los dibujos
        </button>
      )}
    </div>
  );
}
