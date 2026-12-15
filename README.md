# Análisis de vídeo para entrenamiento de fuerza

App web personal para analizar vídeos de series de fuerza: reproductor preciso, dibujos sobre el vídeo y notas con marca de tiempo. Todo ocurre en el navegador; los vídeos no se suben a ningún sitio.

## Estado
- [x] Fase 1: reproductor + dibujo + notas
- [x] Fase 2: ángulos, inclinación, líneas de referencia, cuadrícula, comparación de vídeos, notas de voz y dictado
- [x] Fase 2B: módulo de carrera (overstriding, cadencia, plantillas de ángulos, tiempos de contacto/vuelo)
- [ ] Fase 3: carpeta local + clientes + historial
- [ ] Fase 4: exportar vídeo anotado + PDF
- [ ] Fase 5: seguimiento de barra, pérdida de velocidad, reps
- [ ] Fase 6: publicación + PWA
- [ ] Fase 7 (opcional): esqueleto automático con IA (MediaPipe)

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
