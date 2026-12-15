// Utilidades de tiempo.

/** Convierte segundos a texto "m:ss.d" (por ejemplo 4.25 -> "0:04.2"). */
export function formatTime(seconds, decimals = 1) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  const sText = s.toFixed(decimals).padStart(decimals ? 3 + decimals : 2, '0');
  return `${m}:${sText}`;
}

/** Genera un identificador único corto. */
export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
