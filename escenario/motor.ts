import { Application, Container, type Ticker } from "pixi.js";
import { EventoLiveSchema } from "./eventos.ts";
import type { Juego } from "./juegos/tipos.ts";

export const ANCHO = 540;
export const ALTO = 960;
const PUERTO_WS_POR_DEFECTO = 3001;

export interface OpcionesMotor {
  urlWebSocket?: string;
  puertoWebSocket?: number;
}

function esPuertoValido(valor: unknown): valor is number {
  return (
    typeof valor === "number" &&
    Number.isInteger(valor) &&
    valor >= 1 &&
    valor <= 65535
  );
}

function leerPuerto(valor: unknown): number | undefined {
  if (typeof valor === "number") {
    return esPuertoValido(valor) ? valor : undefined;
  }
  if (typeof valor === "string" && /^\d+$/.test(valor.trim())) {
    const numero = Number(valor.trim());
    return esPuertoValido(numero) ? numero : undefined;
  }
  return undefined;
}

function validarUrlWebSocket(valor: unknown): string | undefined {
  if (typeof valor !== "string") {
    return undefined;
  }
  const limpia = valor.trim();
  if (!limpia) {
    return undefined;
  }
  try {
    const url = new URL(limpia);
    if (url.protocol === "ws:" || url.protocol === "wss:") {
      return url.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function resolverUrlWebSocket(
  opciones?: OpcionesMotor,
  ubicacion: Pick<
    Location,
    "hostname" | "protocol" | "search"
  > = window.location,
  env: Record<string, unknown> = import.meta.env ?? {},
): string {
  const urlExplicita = validarUrlWebSocket(opciones?.urlWebSocket);
  if (urlExplicita) {
    return urlExplicita;
  }

  const parametros = new URLSearchParams(ubicacion.search);
  const urlParametro = validarUrlWebSocket(parametros.get("ws"));
  if (urlParametro) {
    return urlParametro;
  }

  const protocolo = ubicacion.protocol === "https:" ? "wss:" : "ws:";
  const host = ubicacion.hostname || "127.0.0.1";

  const puertoOpcion = leerPuerto(opciones?.puertoWebSocket);
  if (puertoOpcion !== undefined) {
    return `${protocolo}//${host}:${puertoOpcion}`;
  }

  const puertoParametro = leerPuerto(parametros.get("puerto"));
  if (puertoParametro !== undefined) {
    return `${protocolo}//${host}:${puertoParametro}`;
  }

  const urlEnv = validarUrlWebSocket(env.VITE_LIVE_WS_URL);
  if (urlEnv) {
    return urlEnv;
  }

  const puertoEnv =
    leerPuerto(env.VITE_LIVE_WS_PUERTO) ?? PUERTO_WS_POR_DEFECTO;
  return `${protocolo}//${host}:${puertoEnv}`;
}

export class Motor {
  readonly aplicacion = new Application();
  readonly escena = new Container();
  private juego?: Juego;
  private socket?: WebSocket;
  private reintento?: number;
  private iniciado = false;
  private aplicacionIniciada = false;
  private destruido = false;
  private ultimoUsuario?: string;
  private secuenciaPrueba = 0;
  private actualizarTicker?: (ticker: Ticker) => void;
  private manejadorTeclado?: (tecla: KeyboardEvent) => void;
  private manejarMensaje?: (mensaje: MessageEvent) => void;
  private manejarCierre?: () => void;

  constructor(
    private readonly contenedor: HTMLElement,
    private readonly opciones: OpcionesMotor = {},
  ) {}

  async iniciar(juego: Juego): Promise<void> {
    if (this.destruido) {
      throw new Error("El motor ya fue destruido.");
    }
    if (this.iniciado) {
      throw new Error("El motor ya fue iniciado.");
    }

    this.iniciado = true;
    this.juego = juego;
    await this.aplicacion.init({
      width: ANCHO,
      height: ALTO,
      backgroundColor: 0x11090d,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      preference: "webgl",
    });
    this.aplicacionIniciada = true;

    if (this.destruido) {
      this.aplicacion.destroy(
        { removeView: true, releaseGlobalResources: true },
        { children: true },
      );
      this.aplicacionIniciada = false;
      return;
    }

    this.aplicacion.stage.addChild(this.escena);
    this.contenedor.replaceChildren(this.aplicacion.canvas);
    const tituloJuego = juego.titulo ?? juego.nombre;
    document.title = `${tituloJuego} | TikTok LIVE`;
    this.contenedor.setAttribute("aria-label", tituloJuego);

    this.actualizarTicker = (ticker: Ticker): void => {
      this.juego?.actualizar(Math.min(ticker.deltaMS / 1000, 0.05));
    };
    this.aplicacion.ticker.add(this.actualizarTicker);

    juego.iniciar(this);
    this.escucharTeclado();
    this.conectar();
  }

  recibir(evento: unknown): void {
    if (this.destruido) {
      return;
    }

    const resultado = EventoLiveSchema.safeParse(evento);
    if (!resultado.success) {
      console.warn("Se descartó un evento inválido.", resultado.error.issues);
      return;
    }

    if (resultado.data.tipo === "entra") {
      this.ultimoUsuario = resultado.data.usuario;
    }
    this.juego?.alEvento(resultado.data);
  }

  destruir(): void {
    if (this.destruido) {
      return;
    }
    this.destruido = true;

    if (this.reintento !== undefined) {
      window.clearTimeout(this.reintento);
      this.reintento = undefined;
    }

    const socket = this.socket;
    this.socket = undefined;
    if (socket) {
      if (this.manejarMensaje) {
        socket.removeEventListener("message", this.manejarMensaje);
      }
      if (this.manejarCierre) {
        socket.removeEventListener("close", this.manejarCierre);
      }
      if (
        socket.readyState === WebSocket.CONNECTING ||
        socket.readyState === WebSocket.OPEN
      ) {
        socket.close(1000, "Motor destruido");
      }
    }
    this.manejarMensaje = undefined;
    this.manejarCierre = undefined;

    if (this.manejadorTeclado) {
      window.removeEventListener("keydown", this.manejadorTeclado);
      this.manejadorTeclado = undefined;
    }

    this.juego?.destruir?.();
    this.juego = undefined;

    if (this.aplicacionIniciada) {
      if (this.actualizarTicker) {
        this.aplicacion.ticker.remove(this.actualizarTicker);
        this.actualizarTicker = undefined;
      }
      this.aplicacion.destroy(
        { removeView: true, releaseGlobalResources: true },
        { children: true },
      );
      this.aplicacionIniciada = false;
    }
  }

  private conectar(): void {
    if (this.destruido) {
      return;
    }

    const socket = new WebSocket(resolverUrlWebSocket(this.opciones));
    this.socket = socket;

    const manejarMensaje = (mensaje: MessageEvent): void => {
      let contenido: unknown;
      try {
        contenido = JSON.parse(String(mensaje.data));
      } catch (error) {
        console.warn("Se recibió un mensaje WebSocket que no es JSON.", error);
        return;
      }
      this.recibir(contenido);
    };

    const manejarCierre = (): void => {
      if (this.socket === socket && !this.destruido) {
        this.reintento = window.setTimeout(() => {
          this.reintento = undefined;
          this.conectar();
        }, 1500);
      }
    };

    this.manejarMensaje = manejarMensaje;
    this.manejarCierre = manejarCierre;
    socket.addEventListener("message", manejarMensaje);
    socket.addEventListener("close", manejarCierre);
  }

  private escucharTeclado(): void {
    const manejarTecla = (tecla: KeyboardEvent): void => {
      if (tecla.repeat || tecla.altKey || tecla.ctrlKey || tecla.metaKey) {
        return;
      }

      const key = tecla.key.toLowerCase();
      if (key === "j") {
        this.secuenciaPrueba += 1;
        this.recibir({
          tipo: "entra",
          usuario: `Teclado${this.secuenciaPrueba}`,
        });
        return;
      }

      if (key === "r" || key === "g") {
        const usuario =
          this.juego?.usuarioParaPrueba?.() ?? this.ultimoUsuario ?? "Invitado";
        this.recibir({
          tipo: "regalo",
          usuario,
          regalo: key === "r" ? "rose" : "galaxy",
          cantidad: 1,
        });
      }
    };

    this.manejadorTeclado = manejarTecla;
    window.addEventListener("keydown", manejarTecla);
  }
}
