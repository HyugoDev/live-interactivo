import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Motor } from "../../motor.ts";
import { DURACION_FIN_RONDA } from "./estado.ts";
import { JuegoCirculos } from "./index.ts";

vi.mock("gsap", () => ({
  gsap: {
    to: vi.fn((_obj, opts?: { onComplete?: () => void }) => {
      opts?.onComplete?.();
    }),
    fromTo: vi.fn(),
    killTweensOf: vi.fn(),
  },
}));

vi.mock("pixi.js", () => {
  class DisplayObjectMock {
    children: DisplayObjectMock[] = [];
    parent: DisplayObjectMock | null = null;
    visible = true;
    alpha = 1;
    tint = 0xffffff;
    rotation = 0;
    zIndex = 0;
    sortableChildren = false;
    label = "";
    x = 0;
    y = 0;
    width = 0;
    height = 0;
    mask: unknown = null;
    scale = {
      x: 1,
      y: 1,
      set: (x: number, y = x): void => {
        this.scale.x = x;
        this.scale.y = y;
      },
    };
    position = {
      set: (x: number, y = x): void => {
        this.x = x;
        this.y = y;
      },
    };
    anchor = { set: vi.fn() };

    addChild = (...items: DisplayObjectMock[]): void => {
      for (const item of items) {
        item.parent = this;
        this.children.push(item);
      }
    };

    addChildAt = (item: DisplayObjectMock, indice: number): void => {
      item.parent = this;
      this.children.splice(indice, 0, item);
    };

    destroy = (): void => {
      this.parent = null;
      this.children = [];
    };
  }

  class GraphicsMock extends DisplayObjectMock {
    clear = (): this => this;
    rect = (): this => this;
    roundRect = (): this => this;
    circle = (): this => this;
    poly = (): this => this;
    moveTo = (): this => this;
    lineTo = (): this => this;
    closePath = (): this => this;
    fill = (): this => this;
    stroke = (): this => this;
  }

  class TextMock extends DisplayObjectMock {
    text = "";
    constructor(opts?: { text?: string }) {
      super();
      this.text = opts?.text ?? "";
    }
  }

  class SpriteMock extends DisplayObjectMock {}

  return {
    Assets: {
      load: vi.fn(async () => ({})),
      unload: vi.fn(async () => {}),
    },
    Container: DisplayObjectMock,
    Graphics: GraphicsMock,
    Sprite: SpriteMock,
    Text: TextMock,
    Texture: class {},
  };
});

async function crearEscenaPrueba(): Promise<{
  escena: unknown;
}> {
  const { Container } = await import("pixi.js");
  return { escena: new Container() };
}

describe("JuegoCirculos integración de rondas, regalos y cola", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("procesa regalos con combos, cierra ronda con victorias y rota cola de espera", async () => {
    const motorStub = (await crearEscenaPrueba()) as unknown as Motor;
    const juego = new JuegoCirculos({
      duracionRonda: 6,
      maxParticipantes: 2,
      audio: false,
    });
    juego.iniciar(motorStub);

    juego.alEvento({ tipo: "entra", usuario: "Luna" });
    juego.alEvento({ tipo: "entra", usuario: "Sol" });
    juego.alEvento({ tipo: "entra", usuario: "Estrella" });

    expect(juego.cantidadParticipantes).toBe(2);
    expect(juego.enCola).toBe(1);

    const masaInicialSol = juego.buscarMasaTotal("Sol");
    juego.alEvento({
      tipo: "regalo",
      usuario: "Sol",
      regalo: "crown",
      cantidad: 3,
    });
    juego.alEvento({
      tipo: "regalo",
      usuario: "Sol",
      regalo: "doughnut",
      cantidad: 2,
    });
    juego.alEvento({
      tipo: "regalo",
      usuario: "Luna",
      regalo: "galaxy",
      cantidad: 2,
    });
    juego.alEvento({
      tipo: "regalo",
      usuario: "Luna",
      regalo: "desconocido",
      cantidad: 1,
    });
    juego.alEvento({
      tipo: "comentario",
      usuario: "Estrella",
      texto: "\u0000¡Vamos!",
    });

    expect(juego.buscarMasaTotal("Sol")).toBeGreaterThan(masaInicialSol);

    for (let i = 0; i < 140; i += 1) {
      juego.actualizar(0.05);
    }

    expect(juego.rondaTerminada).toBe(true);
    expect(juego.ganadorActual).toBe("Sol");
    expect(juego.obtenerVictorias("Sol")).toBe(1);

    const pasosDescanso = Math.ceil(DURACION_FIN_RONDA / 0.05) + 2;
    for (let i = 0; i < pasosDescanso; i += 1) {
      juego.actualizar(0.05);
    }

    expect(juego.rondaTerminada).toBe(false);
    expect(juego.cantidadParticipantes).toBe(2);
    expect(juego.enCola).toBe(1);
    expect(juego.buscarMasaTotal("Estrella")).toBeGreaterThan(0);
    expect(juego.buscarMasaTotal("Sol")).toBeGreaterThan(0);
    expect(juego.obtenerVictorias("Sol")).toBe(1);

    juego.destruir();
  });

  it("incorpora de la cola inmediatamente cuando se libera un cupo", async () => {
    const motorStub = (await crearEscenaPrueba()) as unknown as Motor;
    const juego = new JuegoCirculos({
      duracionRonda: 30,
      maxParticipantes: 2,
      audio: false,
    });
    juego.iniciar(motorStub);

    juego.alEvento({ tipo: "entra", usuario: "Luna" });
    juego.alEvento({ tipo: "entra", usuario: "Sol" });
    juego.alEvento({ tipo: "entra", usuario: "Estrella" });

    expect(juego.enCola).toBe(1);
    expect(juego.retirarParticipante("Luna")).toBe(true);
    expect(juego.enCola).toBe(0);
    expect(juego.cantidadParticipantes).toBe(2);
    expect(juego.buscarMasaTotal("Estrella")).toBeGreaterThan(0);

    juego.destruir();
  });
});
