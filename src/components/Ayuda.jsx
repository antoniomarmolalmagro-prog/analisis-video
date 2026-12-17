// Ventana de ayuda con los atajos de teclado y los gestos táctiles.
import React from 'react';

const ATAJOS = [
  ['Espacio', 'Reproducir / pausa'],
  ['← / →', 'Fotograma anterior / siguiente (también , y .)'],
  ['Mayús + ← / →', 'Retroceder / avanzar 1 segundo'],
  ['+ / −', 'Más / menos velocidad'],
  ['I / O', 'Marcar entrada / salida del bucle'],
  ['B', 'Activar / desactivar bucle'],
  ['Inicio', 'Ir a la entrada del bucle (o al principio)'],
  ['✂ Recortar', 'Botón junto al bucle: conserva solo el tramo entre [ y ]'],
  ['N', 'Escribir una nota nueva (Ctrl + Intro la añade)'],
  ['V H P L F C R T E', 'Seleccionar, mover, lápiz, línea, flecha, círculo, rectángulo, texto, borrar'],
  ['A K Y J', 'Ángulo de 3 puntos, inclinación respecto a la vertical, línea vertical, línea horizontal'],
  ['G', 'Cuadrícula: gruesa → fina → sin cuadrícula'],
  ['Z / X', 'Carrera: contacto del pie izquierdo / derecho en el fotograma actual'],
  ['Mayús + Z / X', 'Carrera: despegue del pie izquierdo / derecho'],
  ['S', 'Carrera: herramienta de overstriding (cadera → talón)'],
  ['Esc', 'Cancelar el ángulo a medio marcar / quitar la selección'],
  ['Supr', 'Borrar el dibujo seleccionado'],
  ['Ctrl + Z / Ctrl + Y', 'Deshacer / rehacer'],
  ['Rueda del ratón', 'Zoom sobre el punto del cursor'],
  ['Botón derecho + arrastrar', 'Desplazar el vídeo con zoom'],
  ['0', 'Quitar el zoom'],
  ['?', 'Mostrar / ocultar esta ayuda'],
];

export default function Ayuda({ onCerrar }) {
  return (
    <div className="modal-fondo" onClick={onCerrar}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Atajos y gestos</h2>
        <table>
          <tbody>
            {ATAJOS.map(([k, d]) => (
              <tr key={k}><td><kbd>{k}</kbd></td><td>{d}</td></tr>
            ))}
          </tbody>
        </table>
        <h3>En el móvil</h3>
        <ul>
          <li>Pellizca con dos dedos para hacer zoom y arrástralos para desplazarte.</li>
          <li>Con un dedo dibujas con la herramienta elegida.</li>
          <li>Usa «✋» para desplazar el vídeo con un dedo cuando tengas zoom.</li>
          <li>
            Medir un ángulo: pausa el vídeo, elige «∠ Ángulo» y toca 3 puntos: un extremo (cadera), el vértice (rodilla) y el
            otro extremo (tobillo). Mantén el dedo pulsado y desliza para afinar con la lupa; el punto se coloca al levantarlo.
          </li>
          <li>Para ajustar un ángulo ya hecho, arrastra sus puntos blancos (con «∠ Ángulo» o con «↖ Ajustar»).</li>
        </ul>
        <button className="btn-primario" onClick={onCerrar}>Cerrar</button>
      </div>
    </div>
  );
}
