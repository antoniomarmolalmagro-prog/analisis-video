// Barra de herramientas de dibujo: herramienta, color, grosor, deshacer/rehacer.
import React from 'react';

export const HERRAMIENTAS = [
  { id: 'seleccionar', icono: '↖', nombre: 'Seleccionar y mover', tecla: 'V' },
  { id: 'mover', icono: '✋', nombre: 'Desplazar el vídeo con zoom', tecla: 'H' },
  { id: 'libre', icono: '✎', nombre: 'Dibujo libre', tecla: 'P' },
  { id: 'linea', icono: '╱', nombre: 'Línea', tecla: 'L' },
  { id: 'flecha', icono: '➚', nombre: 'Flecha', tecla: 'F' },
  { id: 'circulo', icono: '◯', nombre: 'Círculo / elipse', tecla: 'C' },
  { id: 'rect', icono: '▭', nombre: 'Rectángulo', tecla: 'R' },
  { id: 'texto', icono: 'T', nombre: 'Texto', tecla: 'T' },
  { id: 'angulo', icono: '∠', nombre: 'Ángulo de 3 puntos (p. ej. cadera-rodilla-tobillo)', tecla: 'A' },
  { id: 'inclinacion', icono: '⦣', nombre: 'Inclinación respecto a la vertical (tronco, tibia…)', tecla: 'K' },
  { id: 'vertical', icono: '┆', nombre: 'Línea vertical de referencia', tecla: 'Y' },
  { id: 'horizontal', icono: '┄', nombre: 'Línea horizontal de referencia', tecla: 'J' },
  { id: 'borrar', icono: '⌫', nombre: 'Borrar (toca un dibujo)', tecla: 'E' },
];

export const COLORES = ['#ff3b30', '#ffcc00', '#34c759', '#00c7ff', '#2f6bff', '#ffffff', '#000000'];

export default function Toolbar({
  herramienta, setHerramienta, color, setColor, grosor, setGrosor,
  onDeshacer, onRehacer, puedeDeshacer, puedeRehacer, cuadricula, onCuadricula,
}) {
  return (
    <div className="toolbar">
      <div className="grupo herramientas">
        {HERRAMIENTAS.map((h) => (
          <button
            key={h.id}
            className={'btn-herr' + (herramienta === h.id ? ' activo' : '')}
            onClick={() => setHerramienta(h.id)}
            title={`${h.nombre} (${h.tecla})`}
            aria-label={h.nombre}
          >
            {h.icono}
          </button>
        ))}
      </div>

      <div className="grupo colores">
        {COLORES.map((c) => (
          <button
            key={c}
            className={'btn-color' + (color === c ? ' activo' : '')}
            style={{ background: c }}
            onClick={() => setColor(c)}
            aria-label={`Color ${c}`}
          />
        ))}
        <label className="btn-color personal" title="Otro color">
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
      </div>

      <div className="grupo grosor" title="Grosor del trazo y tamaño del texto">
        <span className="tenue">Grosor</span>
        <input type="range" min="1" max="14" value={grosor} onChange={(e) => setGrosor(Number(e.target.value))} />
        <span className="muestra-grosor" style={{ width: grosor + 4, height: grosor + 4, background: color }} />
      </div>

      <div className="grupo">
        <button
          className={'btn-herr' + (cuadricula ? ' activo' : '')}
          onClick={onCuadricula}
          title="Cuadrícula: pulsa para cambiar el tamaño o quitarla (G)"
        >
          #
        </button>
        <button className="btn-herr" onClick={onDeshacer} disabled={!puedeDeshacer} title="Deshacer (Ctrl+Z)">↶</button>
        <button className="btn-herr" onClick={onRehacer} disabled={!puedeRehacer} title="Rehacer (Ctrl+Y)">↷</button>
      </div>
    </div>
  );
}
