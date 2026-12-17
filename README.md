# Análisis de vídeo para entrenamiento de fuerza

App web personal para analizar vídeos de series de fuerza: reproductor preciso, dibujos sobre el vídeo y notas con marca de tiempo. Todo ocurre en el navegador; los vídeos no se suben a ningún sitio.

## Estado
- [x] Fase 1: reproductor + dibujo + notas
- [x] Fase 2: ángulos, inclinación, líneas de referencia, cuadrícula, comparación de vídeos, notas de voz y dictado
- [x] Fase 2B: módulo de carrera (overstriding, cadencia, plantillas de ángulos, tiempos de contacto/vuelo)
- [x] Fase 3: carpeta local (Chrome/Edge de ordenador), fichas de clientes, historial, evolución y seguimiento de correcciones
- [x] Fase 4: exportar vídeo anotado (MP4 con pausas y notas de voz), informe PDF y grabar revisión con voz
- [x] Fase 5: seguimiento de la barra, repeticiones, velocidad media y pérdida de velocidad (1.ª vs última)
- [x] Extra: recortar el vídeo (tramo entre entrada y salida; los dibujos y notas se mueven; el original se conserva)
- [ ] Fase 6: publicación + PWA
- [x] Fase 7: esqueleto automático con IA (MediaPipe Pose, ejecutado en el navegador; modelo y motor servidos por la propia app)

## Decisiones
- Pérdida de velocidad = (velocidad rep 1 − velocidad última rep) / velocidad rep 1.
- Carpetas de análisis: `AAAA-MM-DD_ejercicio` (sufijo `_2` si se repite el mismo día).
- Grabar revisión con voz (vídeo con narración) va en la Fase 4.
- Por defecto los dibujos se ven desde el instante en que se crean hasta que se borran.

## Para desarrolladores
```
npm install
npm run dev      # servidor local en http://localhost:5173
npm run build    # genera la carpeta dist/ para publicar
```

## Estructura de la carpeta de clientes (Fase 3)

```
<carpeta elegida>/
  Ana Pérez/
    cliente.json                 ← ficha: nombre, notas, disciplinas
    2026-11-01_sentadilla/
      video.mp4                  ← copia del vídeo original
      video_recortado.mp4        ← si se ha recortado (pasa a ser el vídeo del análisis)
      analisis.json              ← dibujos, notas, datos de carrera y resumen
      audios/<id>.webm           ← notas de voz
      esqueleto.json             ← esqueleto detectado con IA (si se ha hecho)
```
