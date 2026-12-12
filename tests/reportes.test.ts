import { describe, expect, it } from "vitest";
import { alturaBarra, formatMin, formatPct, horasConMovimiento } from "../src/lib/reportes";

describe("formatMin / formatPct", () => {
  it("sin datos muestra raya, no cero", () => {
    expect(formatMin(null)).toBe("—");
    expect(formatPct(null)).toBe("—");
  });
  it("formatea minutos", () => {
    expect(formatMin(0.4)).toBe("< 1 min");
    expect(formatMin(12.34)).toBe("12.3 min");
    expect(formatPct(25)).toBe("25 %");
  });
});

describe("alturaBarra", () => {
  it("proporcional al máximo y un valor pequeño sigue visible", () => {
    expect(alturaBarra(50, 100)).toBe(50);
    expect(alturaBarra(100, 100)).toBe(100);
    expect(alturaBarra(1, 1000)).toBe(3);
    expect(alturaBarra(0, 100)).toBe(0);
    expect(alturaBarra(5, 0)).toBe(0);
  });
});

describe("horasConMovimiento", () => {
  const dia = Array.from({ length: 24 }, (_, hora) => ({ hora, turnos: 0 }));
  it("recorta los extremos vacíos dejando una hora de margen", () => {
    const d = dia.map((h) => (h.hora === 8 || h.hora === 11 ? { ...h, turnos: 3 } : h));
    expect(horasConMovimiento(d).map((h) => h.hora)).toEqual([7, 8, 9, 10, 11, 12]);
  });
  it("sin movimiento devuelve vacío", () => {
    expect(horasConMovimiento(dia)).toEqual([]);
  });
  it("no se sale de 0–23", () => {
    const d = dia.map((h) => (h.hora === 0 || h.hora === 23 ? { ...h, turnos: 1 } : h));
    expect(horasConMovimiento(d)).toHaveLength(24);
  });
});
