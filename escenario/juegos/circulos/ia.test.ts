import { describe, expect, it } from "vitest";
import { calcularRadioVisual } from "./estado.ts";
import {
  GrillaComida,
  actualizarVelocidadIA,
  buscarPresaViable,
  calcularVelocidadMaxima,
  type CelulaIA,
  type ComidaIA,
  type VirusIA,
} from "./ia.ts";

function celula(
  id: number,
  usuario: string,
  x: number,
  y: number,
  masa: number,
  extra: Partial<CelulaIA> = {},
): CelulaIA {
  return {
    id,
    usuario,
    vida: 1,
    masa,
    x,
    y,
    vx: 0,
    vy: 0,
    radio: calcularRadioVisual(masa),
    fusionDisponible: 0,
    inmuneVirusHasta: 0,
    impulsoHasta: 0,
    ...extra,
  };
}

function crearGrillaConComida(pellets: ComidaIA[]): GrillaComida {
  const grilla = new GrillaComida(2400, 2400, pellets.length);
  for (let i = 0; i < pellets.length; i += 1) {
    grilla.actualizarPellet(i, pellets[i].x, pellets[i].y);
  }
  return grilla;
}

describe("IA de Agar FFA", () => {
  it("evita virus cuando la célula es grande y vulnerable", () => {
    const grande = celula(1, "Luna", 1000, 1000, 500, { vx: 80, vy: 0 });
    const virus: VirusIA[] = [{ x: 1120, y: 1000, radio: 54 }];
    const comida: ComidaIA[] = [{ x: 1300, y: 1000, masa: 1 }];
    const grilla = crearGrillaConComida(comida);

    actualizarVelocidadIA(
      grande,
      [grande],
      virus,
      grilla,
      comida,
      2400,
      2400,
      10,
      400,
      0.05,
    );

    expect(grande.vx).toBeLessThan(80);
  });

  it("busca refugio en un virus cuando es pequeña y huye de un depredador", () => {
    const pequena = celula(1, "Sol", 1000, 1000, 20);
    const depredador = celula(2, "Titan", 1220, 1000, 1200);
    const virus: VirusIA[] = [{ x: 1000, y: 860, radio: 54 }];
    const comida: ComidaIA[] = [];
    const grilla = crearGrillaConComida(comida);

    for (let i = 0; i < 10; i += 1) {
      actualizarVelocidadIA(
        pequena,
        [pequena, depredador],
        virus,
        grilla,
        comida,
        2400,
        2400,
        10,
        400,
        0.05,
      );
    }

    expect(pequena.vx).toBeLessThan(0);
    expect(pequena.vy).toBeLessThan(0);
  });

  it("se desliza a lo largo de la pared sin atascarse al huir de un depredador", () => {
    const presa = celula(1, "Sol", 50, 1200, 20);
    const depredador = celula(2, "Titan", 220, 1140, 1000);
    const grilla = crearGrillaConComida([]);

    for (let i = 0; i < 20; i += 1) {
      actualizarVelocidadIA(
        presa,
        [presa, depredador],
        [],
        grilla,
        [],
        2400,
        2400,
        10,
        400,
        0.05,
      );
      presa.x = Math.max(presa.radio, presa.x + presa.vx * 0.05);
      presa.y += presa.vy * 0.05;
    }

    expect(presa.x).toBeGreaterThan(presa.radio);
    expect(presa.vy).toBeGreaterThan(100);
    expect(presa.y).toBeGreaterThan(1240);
  });

  it("reagrupa fragmentos propios cuando ya pueden fusionarse", () => {
    const fragA = celula(1, "Luna", 900, 1000, 150, { fusionDisponible: 5 });
    const fragB = celula(2, "Luna", 1180, 1000, 150, { fusionDisponible: 5 });
    const grilla = crearGrillaConComida([]);

    for (let i = 0; i < 8; i += 1) {
      actualizarVelocidadIA(
        fragA,
        [fragA, fragB],
        [],
        grilla,
        [],
        2400,
        2400,
        10,
        400,
        0.05,
      );
    }

    expect(fragA.vx).toBeGreaterThan(40);
  });

  it("permite superar la velocidad base cuando tiene impulso de rosa activo", () => {
    const luchador = celula(1, "Luna", 800, 1000, 200, {
      impulsoHasta: 12,
    });
    const presa = celula(2, "Sol", 1050, 1000, 80);
    const grilla = crearGrillaConComida([]);

    for (let i = 0; i < 15; i += 1) {
      actualizarVelocidadIA(
        luchador,
        [luchador, presa],
        [],
        grilla,
        [],
        2400,
        2400,
        10,
        400,
        0.05,
      );
    }

    const velocidadBase = calcularVelocidadMaxima(luchador.masa);
    expect(luchador.vx).toBeGreaterThan(velocidadBase * 1.25);
  });

  it("ignora presas ocultas bajo un virus si el cazador es grande", () => {
    const cazador = celula(1, "Titan", 900, 1000, 600);
    const escondida = celula(2, "Pequena", 1120, 1000, 20);
    const expuesta = celula(3, "Media", 1250, 1000, 120);
    const virus: VirusIA[] = [{ x: 1120, y: 1000, radio: 54 }];

    const elegida = buscarPresaViable(
      cazador,
      [cazador, escondida, expuesta],
      virus,
      2400,
      2400,
      10,
      0,
      400,
    );

    expect(elegida?.id).toBe(3);
  });
});
