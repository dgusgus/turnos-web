// Lógica pura de presentación de reportes (con tests en tests/reportes.test.ts).

/** 12.34 → "12.3 min" · 0.4 → "< 1 min" · null → "—" (sin datos: no se muestra un 0 engañoso). */
export function formatMin(min: number | null): string {
  if (min === null) return "—";
  if (min < 1) return "< 1 min";
  return `${Math.round(min * 10) / 10} min`;
}

export const formatPct = (pct: number | null) => (pct === null ? "—" : `${pct} %`);

/** Altura (0–100) de una barra respecto al máximo. Un valor > 0 siempre se ve (mínimo 3 %). */
export function alturaBarra(valor: number, maximo: number): number {
  if (valor <= 0 || maximo <= 0) return 0;
  return Math.max(3, Math.round((valor / maximo) * 100));
}

/** Recorta las horas sin movimiento de los extremos (de 24 barras a las que importan). */
export function horasConMovimiento<T extends { hora: number; turnos: number }>(porHora: T[]): T[] {
  const con = porHora.filter((h) => h.turnos > 0);
  if (con.length === 0) return [];
  const primera = Math.max(0, (con[0] as T).hora - 1);
  const ultima = Math.min(23, (con[con.length - 1] as T).hora + 1);
  return porHora.filter((h) => h.hora >= primera && h.hora <= ultima);
}
