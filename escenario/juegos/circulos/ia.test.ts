import { describe, expect, it } from "vitest";
import { calcularRadioVisual, limitarPosicionAlMapa } from "./estado.ts";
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

  it("nunca queda bloqueada en una esquina ni rodeada por dos depredadores opuestos", () => {
    const cercada = celula(1, "Luna", 900, 900, 30);
    const depIzq = celula(2, "TitanA", 720, 900, 900);
    const depDer = celula(3, "TitanB", 1080, 900, 900);
    const grilla = crearGrillaConComida([]);

    for (let i = 0; i < 40; i += 1) {
      actualizarVelocidadIA(
        cercada,
        [cercada, depIzq, depDer],
        [],
        grilla,
        [],
        1800,
        1800,
        i * 0.05,
        400,
        0.05,
      );
      cercada.x += cercada.vx * 0.05;
      cercada.y += cercada.vy * 0.05;
      limitarPosicionAlMapa(cercada, 1800, 1800);
    }

    const distMovida = Math.hypot(cercada.x - 900, cercada.y - 900);
    expect(distMovida).toBeGreaterThan(120);

    const esquinada = celula(4, "Sol", 12, 12, 20);
    limitarPosicionAlMapa(esquinada, 1800, 1800);
    const xInicio = esquinada.x;
    const yInicio = esquinada.y;
    const pelletEsquina: ComidaIA[] = [{ x: 10, y: 10, masa: 2 }];
    const grillaEsquina = crearGrillaConComida(pelletEsquina);
    const depA = celula(5, "AcechadorA", 200, 120, 900);
    const depB = celula(6, "AcechadorB", 120, 200, 900);

    for (let i = 0; i < 60; i += 1) {
      actualizarVelocidadIA(
        esquinada,
        [esquinada, depA, depB],
        [],
        grillaEsquina,
        pelletEsquina,
        1800,
        1800,
        i * 0.05,
        400,
        0.05,
      );
      esquinada.x += esquinada.vx * 0.05;
      esquinada.y += esquinada.vy * 0.05;
      limitarPosicionAlMapa(esquinada, 1800, 1800);
      const rapidez = Math.hypot(esquinada.vx, esquinada.vy);
      expect(rapidez).toBeGreaterThanOrEqual(
        calcularVelocidadMaxima(esquinada.masa) * 0.49,
      );
    }

    expect(
      Math.hypot(esquinada.x - xInicio, esquinada.y - yInicio),
    ).toBeGreaterThan(140);
  });

  it("mantiene movimiento continuo al buscar comida junto a paredes o refugiarse en virus", () => {
    const grande = celula(7, "Coloso", 150, 900, 600);
    const pelletPared: ComidaIA[] = [{ x: 25, y: 900, masa: 2 }];
    const grilla = crearGrillaConComida(pelletPared);

    for (let i = 0; i < 30; i += 1) {
      actualizarVelocidadIA(
        grande,
        [grande],
        [],
        grilla,
        pelletPared,
        1800,
        1800,
        i * 0.05,
        400,
        0.05,
      );
      grande.x += grande.vx * 0.05;
      grande.y += grande.vy * 0.05;
      limitarPosicionAlMapa(grande, 1800, 1800);
      expect(Math.hypot(grande.vx, grande.vy)).toBeGreaterThanOrEqual(
        calcularVelocidadMaxima(grande.masa) * 0.49,
      );
    }

    const refugiada = celula(8, "Chispa", 900, 900, 20);
    const depredador = celula(9, "Titan", 1040, 900, 900);
    const virus: VirusIA[] = [{ x: 900, y: 900, radio: 52 }];

    for (let i = 0; i < 30; i += 1) {
      actualizarVelocidadIA(
        refugiada,
        [refugiada, depredador],
        virus,
        crearGrillaConComida([]),
        [],
        1800,
        1800,
        i * 0.05,
        400,
        0.05,
      );
      refugiada.x += refugiada.vx * 0.05;
      refugiada.y += refugiada.vy * 0.05;
      limitarPosicionAlMapa(refugiada, 1800, 1800);
      expect(Math.hypot(refugiada.vx, refugiada.vy)).toBeGreaterThanOrEqual(
        calcularVelocidadMaxima(refugiada.masa) * 0.49,
      );
    }
  });

  it("mantiene a 30 células en movimiento continuo durante una simulación densa", () => {
    const celulas: CelulaIA[] = Array.from({ length: 30 }, (_, idx) =>
      celula(
        idx + 1,
        `Jugador${idx}`,
        200 + ((idx * 173) % 1400),
        200 + ((idx * 251) % 1400),
        10 + (idx % 6) * 110,
      ),
    );
    const virus: VirusIA[] = Array.from({ length: 14 }, (_, idx) => ({
      x: 250 + ((idx * 317) % 1300),
      y: 250 + ((idx * 419) % 1300),
      radio: 52,
    }));
    const comida: ComidaIA[] = Array.from({ length: 120 }, (_, idx) => ({
      x: 40 + ((idx * 139) % 1720),
      y: 40 + ((idx * 223) % 1720),
      masa: 2,
    }));
    const grilla = crearGrillaConComida(comida);
    const iniciales = celulas.map((c) => ({ x: c.x, y: c.y }));

    for (let paso = 0; paso < 120; paso += 1) {
      for (const c of celulas) {
        actualizarVelocidadIA(
          c,
          celulas,
          virus,
          grilla,
          comida,
          1800,
          1800,
          paso * 0.05,
          400,
          0.05,
        );
        c.x += c.vx * 0.05;
        c.y += c.vy * 0.05;
        limitarPosicionAlMapa(c, 1800, 1800);
        expect(Math.hypot(c.vx, c.vy)).toBeGreaterThanOrEqual(
          calcularVelocidadMaxima(c.masa) * 0.49,
        );
      }
    }

    for (let i = 0; i < celulas.length; i += 1) {
      const desplazamiento = Math.hypot(
        celulas[i].x - iniciales[i].x,
        celulas[i].y - iniciales[i].y,
      );
      expect(desplazamiento).toBeGreaterThan(60);
    }
  });
});
