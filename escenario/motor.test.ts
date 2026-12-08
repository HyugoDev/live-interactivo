import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventoLive } from "./eventos.ts";
import type { Juego } from "./juegos/tipos.ts";
import { Motor, resolverUrlWebSocket } from "./motor.ts";

const ubicacionLocal = {
  hostname: "127.0.0.1",
  protocol: "http:",
  search: "",
};

const mocksMotor = vi.hoisted(() => {
  const tickerCallbacks = new Set<(ticker: { deltaMS: number }) => void>();
  const appInit = vi.fn(async () => {});
  const appDestroy = vi.fn();
  const stageAddChild = vi.fn();
  const tickerAdd = vi.fn((fn: (ticker: { deltaMS: number }) => void) => {
    tickerCallbacks.add(fn);
  });
  const tickerRemove = vi.fn((fn: (ticker: { deltaMS: number }) => void) => {
    tickerCallbacks.delete(fn);
  });

  return {
    tickerCallbacks,
    appInit,
    appDestroy,
    stageAddChild,
    tickerAdd,
    tickerRemove,
  };
});

vi.mock("pixi.js", () => {
  class ContainerMock {
    addChild = vi.fn();
  }
  class ApplicationMock {
    canvas = {};
    stage = { addChild: mocksMotor.stageAddChild };
    ticker = {
      add: mocksMotor.tickerAdd,
      remove: mocksMotor.tickerRemove,
    };
    init = mocksMotor.appInit;
    destroy = mocksMotor.appDestroy;
  }
  return {
    Application: ApplicationMock,
    Container: ContainerMock,
  };
});

class FakeWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instancias: FakeWebSocket[] = [];

  readyState = FakeWebSocket.OPEN;
  closedWith?: { code?: number; reason?: string };
  private readonly listeners = new Map<
    string,
    Set<(evento: { data?: unknown }) => void>
  >();

  constructor(readonly url: string) {
    FakeWebSocket.instancias.push(this);
  }

  addEventListener(
    tipo: string,
    fn: (evento: { data?: unknown }) => void,
  ): void {
    let set = this.listeners.get(tipo);
    if (!set) {
      set = new Set();
      this.listeners.set(tipo, set);
    }
    set.add(fn);
  }

  removeEventListener(
    tipo: string,
    fn: (evento: { data?: unknown }) => void,
  ): void {
    this.listeners.get(tipo)?.delete(fn);
  }

  emitirMensaje(data: unknown): void {
    for (const fn of this.listeners.get("message") ?? []) {
      fn({ data });
    }
  }

  emitirCierre(): void {
    this.readyState = FakeWebSocket.CLOSED;
    for (const fn of this.listeners.get("close") ?? []) {
      fn({});
    }
  }

  close(code?: number, reason?: string): void {
    this.closedWith = { code, reason };
    this.readyState = FakeWebSocket.CLOSED;
  }
}

describe("resolverUrlWebSocket", () => {
  it("usa el puerto configurado en variables de entorno cuando no hay overrides", () => {
    expect(
      resolverUrlWebSocket(undefined, ubicacionLocal, {
        VITE_LIVE_WS_PUERTO: "3456",
      }),
    ).toBe("ws://127.0.0.1:3456");
  });

  it("prioriza opciones explícitas y parámetros de consulta válidos", () => {
    expect(
      resolverUrlWebSocket(
        { urlWebSocket: "wss://live.ejemplo.com/ws" },
        { ...ubicacionLocal, search: "?puerto=4000" },
        { VITE_LIVE_WS_PUERTO: "3456" },
      ),
    ).toBe("wss://live.ejemplo.com/ws");

    expect(
      resolverUrlWebSocket(
        undefined,
        { ...ubicacionLocal, search: "?puerto=4002" },
        { VITE_LIVE_WS_PUERTO: "3456" },
      ),
    ).toBe("ws://127.0.0.1:4002");

    expect(
      resolverUrlWebSocket(
        undefined,
        { ...ubicacionLocal, search: "?ws=wss://obs.local:9443/stream" },
        { VITE_LIVE_WS_PUERTO: "3456" },
      ),
    ).toBe("wss://obs.local:9443/stream");
  });

  it("ignora valores inválidos y usa wss cuando la página usa https", () => {
    expect(
      resolverUrlWebSocket(
        { urlWebSocket: "http://no-valido" },
        {
          hostname: "stream.local",
          protocol: "https:",
          search: "?puerto=99999",
        },
        { VITE_LIVE_WS_PUERTO: "abc" },
      ),
    ).toBe("wss://stream.local:3001");
  });
});

describe("Motor integración", () => {
  const keyListeners = new Set<(tecla: KeyboardEvent) => void>();

  beforeEach(() => {
    vi.useFakeTimers();
    FakeWebSocket.instancias = [];
    mocksMotor.tickerCallbacks.clear();
    mocksMotor.appInit.mockClear();
    mocksMotor.appDestroy.mockClear();
    mocksMotor.stageAddChild.mockClear();
    mocksMotor.tickerAdd.mockClear();
    mocksMotor.tickerRemove.mockClear();
    keyListeners.clear();

    vi.stubGlobal("WebSocket", FakeWebSocket);
    vi.stubGlobal("document", { title: "" });
    vi.stubGlobal("window", {
      devicePixelRatio: 1,
      location: { ...ubicacionLocal },
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      addEventListener: (
        tipo: string,
        fn: (tecla: KeyboardEvent) => void,
      ): void => {
        if (tipo === "keydown") {
          keyListeners.add(fn);
        }
      },
      removeEventListener: (
        tipo: string,
        fn: (tecla: KeyboardEvent) => void,
      ): void => {
        if (tipo === "keydown") {
          keyListeners.delete(fn);
        }
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function crearJuegoEspia(): {
    juego: Juego;
    eventos: EventoLive[];
    destruir: ReturnType<typeof vi.fn>;
  } {
    const eventos: EventoLive[] = [];
    const destruir = vi.fn();
    const juego: Juego = {
      nombre: "prueba",
      titulo: "Arena de Prueba",
      iniciar: vi.fn(),
      alEvento: (evento) => {
        eventos.push(evento);
      },
      actualizar: vi.fn(),
      destruir,
    };
    return { juego, eventos, destruir };
  }

  it("valida eventos en Motor.recibir(), procesa WebSocket y atajos de teclado", async () => {
    const contenedor = {
      replaceChildren: vi.fn(),
      setAttribute: vi.fn(),
    } as unknown as HTMLElement;
    const { juego, eventos } = crearJuegoEspia();
    const motor = new Motor(contenedor, { puertoWebSocket: 3222 });

    await motor.iniciar(juego);

    expect(FakeWebSocket.instancias).toHaveLength(1);
    expect(FakeWebSocket.instancias[0].url).toBe("ws://127.0.0.1:3222");

    motor.recibir({ tipo: "entra", usuario: "Luna" });
    motor.recibir({ tipo: "invalido", usuario: "Luna" });
    motor.recibir({
      tipo: "regalo",
      usuario: "Luna",
      regalo: "rose",
      cantidad: 0,
    });

    FakeWebSocket.instancias[0].emitirMensaje(
      JSON.stringify({
        tipo: "regalo",
        usuario: "Luna",
        regalo: "rose",
        cantidad: 2,
      }),
    );
    FakeWebSocket.instancias[0].emitirMensaje("no-es-json");

    for (const listener of keyListeners) {
      listener({ key: "j", repeat: false } as KeyboardEvent);
      listener({ key: "r", repeat: false } as KeyboardEvent);
    }

    expect(eventos).toEqual([
      { tipo: "entra", usuario: "Luna" },
      { tipo: "regalo", usuario: "Luna", regalo: "rose", cantidad: 2 },
      { tipo: "entra", usuario: "Teclado1" },
      { tipo: "regalo", usuario: "Teclado1", regalo: "rose", cantidad: 1 },
    ]);

    motor.destruir();
  });

  it("limpia socket, temporizador de reconexión, teclado, juego y ticker en destruir()", async () => {
    const contenedor = {
      replaceChildren: vi.fn(),
      setAttribute: vi.fn(),
    } as unknown as HTMLElement;
    const { juego, eventos, destruir } = crearJuegoEspia();
    const motor = new Motor(contenedor);

    await motor.iniciar(juego);
    const socketInicial = FakeWebSocket.instancias[0];
    socketInicial.emitirCierre();

    motor.destruir();
    vi.advanceTimersByTime(5000);
    motor.recibir({ tipo: "entra", usuario: "Tarde" });

    expect(FakeWebSocket.instancias).toHaveLength(1);
    expect(keyListeners.size).toBe(0);
    expect(mocksMotor.tickerRemove).toHaveBeenCalledTimes(1);
    expect(mocksMotor.appDestroy).toHaveBeenCalledTimes(1);
    expect(destruir).toHaveBeenCalledTimes(1);
    expect(eventos).toEqual([]);
  });
});
