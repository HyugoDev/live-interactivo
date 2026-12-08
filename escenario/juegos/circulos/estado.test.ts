import { describe, expect, it } from "vitest";
import {
  MASA_INICIAL,
  MASA_MAXIMA,
  agregarCombatiente,
  actualizarFinRonda,
  calcularClasificacion,
  calcularMasaAbsorbida,
  calcularRadioVisual,
  crearEstadoRonda,
  limitarPosicionAlMapa,
  perderMasa,
  puedeAbsorber,
  repartirMasa,
  type Combatiente,
} from "./estado.ts";

function combatiente(usuario: string, masa: number, bajas = 0): Combatiente {
  return { usuario, vida: 1, masa, bajas };
}

describe("reglas Agar FFA", () => {
  it("solo absorbe con 25 % más masa y cuando cubre el centro de la presa", () => {
    expect(puedeAbsorber(125, 100, 50, 49)).toBe(true);
    expect(puedeAbsorber(124, 100, 50, 10)).toBe(false);
    expect(puedeAbsorber(125, 100, 50, 50)).toBe(false);
  });

  it("transfiere la masa completa hasta el tope de célula", () => {
    expect(calcularMasaAbsorbida(100, 45)).toBe(145);
    expect(calcularMasaAbsorbida(MASA_MAXIMA - 5, 20)).toBe(MASA_MAXIMA);
    expect(calcularRadioVisual(MASA_INICIAL)).toBeGreaterThan(0);
  });

  it("pierde 0.2 % de masa por segundo sin caer bajo la masa inicial", () => {
    expect(perderMasa(1000, 1)).toBeCloseTo(998);
    expect(perderMasa(MASA_INICIAL, 100)).toBe(MASA_INICIAL);
  });

  it("parte la masa del virus en fragmentos que conservan el total", () => {
    const partes = repartirMasa(800, 8);

    expect(partes).toHaveLength(8);
    expect(partes.reduce((total, masa) => total + masa, 0)).toBeCloseTo(800);
    expect(new Set(partes).size).toBe(1);
  });

  it("clasifica jugadores sumando la masa de sus células", () => {
    const ranking = calcularClasificacion([
      combatiente("Luna", 20),
      combatiente("Sol", 30, 2),
      combatiente("Luna", 40, 1),
      { ...combatiente("Muerta", 500), vida: 0 },
    ]);

    expect(ranking.map(({ usuario, masa }) => [usuario, masa])).toEqual([
      ["Luna", 60],
      ["Sol", 30],
    ]);
  });

  it("mantiene las células dentro de las paredes cuadradas", () => {
    const celula = { x: 95, y: 5, vx: 10, vy: -10, radio: 20 };

    limitarPosicionAlMapa(celula, 100, 100);

    expect(celula.x).toBe(80);
    expect(celula.y).toBe(20);
    expect(celula.vx).toBeLessThan(0);
    expect(celula.vy).toBeGreaterThan(0);
  });

  it("ignora entradas duplicadas y limita a 30 participantes", () => {
    const ronda = crearEstadoRonda<Combatiente>();
    expect(agregarCombatiente(ronda, combatiente("Luna", 10))).toBe(true);
    expect(agregarCombatiente(ronda, combatiente("Luna", 10))).toBe(false);

    for (let i = 1; i < 30; i += 1) {
      expect(agregarCombatiente(ronda, combatiente(`Luchador${i}`, 10))).toBe(
        true,
      );
    }

    expect(agregarCombatiente(ronda, combatiente("Extra", 10))).toBe(false);
  });

  it("permite configurar un máximo personalizado de participantes", () => {
    const ronda = crearEstadoRonda<Combatiente>();

    expect(agregarCombatiente(ronda, combatiente("Uno", 10), 2)).toBe(true);
    expect(agregarCombatiente(ronda, combatiente("Dos", 10), 2)).toBe(true);
    expect(agregarCombatiente(ronda, combatiente("Tres", 10), 2)).toBe(false);
  });

  it("limpia el estado de fin de ronda para que el roster pueda reaparecer", () => {
    const ronda = crearEstadoRonda<Combatiente>();
    agregarCombatiente(ronda, combatiente("Luna", 10));
    ronda.ganador = "Luna";
    ronda.terminada = true;
    ronda.tiempoFinal = 4;

    expect(actualizarFinRonda(ronda, 4)).toBe(true);
    expect(ronda.jugadores).toEqual([]);
    expect(ronda.usuarios.size).toBe(0);
    expect(ronda.terminada).toBe(false);
  });
});
