// Gráfica de evolución de una medida a lo largo del tiempo (una sola serie).
// Línea fina con puntos, rejilla discreta, etiqueta del último valor y tooltip al pasar el ratón o el dedo.
import React, { useEffect, useRef, useState } from 'react';

const ALTO = 180;
const MARGEN = { arriba: 16, derecha: 56, abajo: 28, izquierda: 44 };

/** "2026-12-15" -> "15 dic 26" */
export function fechaCorta(f) {
  const [a, m, d] = (f || '').split('-').map(Number);
  if (!a) return f || '';
  return new Date(a, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: '2-digit' });
}

/** puntos: [{ fecha: 'AAAA-MM-DD', valor: número, etiqueta?: texto }] */
export default function GraficaEvolucion({ titulo, unidad, puntos, decimales = 0, ayuda }) {
  const contRef = useRef(null);
  const [ancho, setAncho] = useState(320);
  const [activo, setActivo] = useState(null);
  const [verTabla, setVerTabla] = useState(false);

  useEffect(() => {
    const el = contRef.current;
    if (!el) return;
    const medir = new ResizeObserver(() => setAncho(el.clientWidth || 320));
    medir.observe(el);
    return () => medir.disconnect();
  }, []);

  const datos = [...puntos].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const fmt = (v) => `${v.toFixed(decimales).replace('.', ',')}${unidad ? ` ${unidad}` : ''}`;

  if (datos.length === 0) return null;

  // Escalas: el eje X reparte los análisis por fecha real; el eje Y deja un margen del 10 %.
  const t = datos.map((p) => new Date(p.fecha).getTime());
  const tMin = Math.min(...t), tMax = Math.max(...t);
  const vals = datos.map((p) => p.valor);
  let vMin = Math.min(...vals), vMax = Math.max(...vals);
  // Con valores casi iguales, un rango mínimo evita exagerar diferencias diminutas
  // (y que las marcas del eje salgan todas con el mismo número).
  const rangoMin = Math.max(4 * 10 ** -decimales, Math.abs(vMax + vMin) * 0.05);
  if (vMax - vMin < rangoMin) {
    const centro = (vMax + vMin) / 2;
    vMin = centro - rangoMin / 2;
    vMax = centro + rangoMin / 2;
  }
  const holgura = (vMax - vMin || Math.abs(vMax) || 1) * 0.15;
  vMin -= holgura; vMax += holgura;
  const anchoPlot = Math.max(50, ancho - MARGEN.izquierda - MARGEN.derecha);
  const altoPlot = ALTO - MARGEN.arriba - MARGEN.abajo;
  const x = (i) => MARGEN.izquierda + (tMax === tMin ? anchoPlot / 2 : ((t[i] - tMin) / (tMax - tMin)) * anchoPlot);
  const y = (v) => MARGEN.arriba + (1 - (v - vMin) / (vMax - vMin)) * altoPlot;

  // 3 líneas de rejilla horizontales con valores "redondos".
  const marcas = [0, 0.5, 1].map((f) => vMin + (vMax - vMin) * f);
  const ultimo = datos.length - 1;

  // Punto más cercano al puntero (en horizontal).
  const alMover = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    let mejor = 0;
    datos.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(mejor) - px)) mejor = i; });
    setActivo(mejor);
  };

  return (
    <div className="grafica" ref={contRef}>
      <div className="fila">
        <h4>{titulo}</h4>
        <button className="enlace" onClick={() => setVerTabla((v) => !v)}>{verTabla ? 'Ver gráfica' : 'Ver tabla'}</button>
      </div>
      {ayuda && <p className="ayuda">{ayuda}</p>}
      {verTabla ? (
        <table className="tabla-tiempos">
          <thead><tr><th>Fecha</th><th>{titulo}</th></tr></thead>
          <tbody>
            {datos.map((p, i) => <tr key={i}><td>{fechaCorta(p.fecha)}{p.etiqueta ? ` · ${p.etiqueta}` : ''}</td><td>{fmt(p.valor)}</td></tr>)}
          </tbody>
        </table>
      ) : (
        <div className="grafica-lienzo">
          <svg
            width={ancho}
            height={ALTO}
            role="img"
            aria-label={`${titulo}: ${datos.map((p) => `${fechaCorta(p.fecha)} ${fmt(p.valor)}`).join('; ')}`}
            onPointerMove={alMover}
            onPointerDown={alMover}
            onPointerLeave={() => setActivo(null)}
          >
            {marcas.map((v, i) => (
              <g key={i}>
                <line x1={MARGEN.izquierda} x2={MARGEN.izquierda + anchoPlot} y1={y(v)} y2={y(v)} className="g-rejilla" />
                <text x={MARGEN.izquierda - 6} y={y(v)} className="g-eje" textAnchor="end" dominantBaseline="middle">
                  {v.toFixed(decimales).replace('.', ',')}
                </text>
              </g>
            ))}
            <text x={MARGEN.izquierda} y={ALTO - 6} className="g-eje">{fechaCorta(datos[0].fecha)}</text>
            {datos.length > 1 && (
              <text x={MARGEN.izquierda + anchoPlot} y={ALTO - 6} className="g-eje" textAnchor="end">{fechaCorta(datos[ultimo].fecha)}</text>
            )}
            {activo != null && <line x1={x(activo)} x2={x(activo)} y1={MARGEN.arriba} y2={MARGEN.arriba + altoPlot} className="g-cruz" />}
            {datos.length > 1 && (
              <polyline points={datos.map((p, i) => `${x(i)},${y(p.valor)}`).join(' ')} className="g-linea" />
            )}
            {datos.map((p, i) => (
              <circle key={i} cx={x(i)} cy={y(p.valor)} r={i === activo ? 6 : 4} className="g-punto" />
            ))}
            {/* Etiqueta directa solo en el último valor. */}
            <text x={x(ultimo) + 10} y={y(datos[ultimo].valor)} className="g-valor" dominantBaseline="middle">
              {datos[ultimo].valor.toFixed(decimales).replace('.', ',')}
            </text>
          </svg>
          {activo != null && (
            <div
              className="g-tooltip"
              style={{ left: Math.min(Math.max(x(activo) - 70, 0), ancho - 140), top: Math.max(y(datos[activo].valor) - 58, 0) }}
            >
              <strong>{fmt(datos[activo].valor)}</strong>
              <span>{fechaCorta(datos[activo].fecha)}{datos[activo].etiqueta ? ` · ${datos[activo].etiqueta}` : ''}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
