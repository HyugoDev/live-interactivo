import { Application, Container } from "pixi.js";
import { EventoLiveSchema, type EventoLive } from "./eventos.ts";
import type { Juego } from "./juegos/tipos.ts";

export const ANCHO = 540;
export const ALTO = 960;

export class Motor {
  readonly aplicacion = new Application();
  readonly escena = new Container();
  private juego?: Juego;
  private socket?: WebSocket;
  private reintento?: number;
  private iniciado = false;
  private ultimoUsuario?: string;
  private secuenciaPrueba = 0;

  constructor(private readonly contenedor: HTMLElement) {}

  async iniciar(juego: Juego): Promise<void> {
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

    this.aplicacion.stage.addChild(this.escena);
    this.contenedor.replaceChildren(this.aplicacion.canvas);
    this.aplicacion.ticker.add((ticker) => {
      this.juego?.actualizar(Math.min(ticker.deltaMS / 1000, 0.05));
    });

    juego.iniciar(this);
    this.escucharTeclado();
    this.conectar();
  }

  recibir(evento: unknown): void {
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

  private conectar(): void {
    const socket = new WebSocket(
      `ws://${window.location.hostname || "127.0.0.1"}:3001`,
    );
    this.socket = socket;

    socket.addEventListener("message", (mensaje) => {
      let contenido: unknown;
      try {
        contenido = JSON.parse(String(mensaje.data));
      } catch (error) {
        console.warn("Se recibió un mensaje WebSocket que no es JSON.", error);
        return;
      }
      this.recibir(contenido);
    });

    socket.addEventListener("close", () => {
      if (this.socket === socket) {
        this.reintento = window.setTimeout(() => this.conectar(), 1500);
      }
    });
  }

  private escucharTeclado(): void {
    window.addEventListener("keydown", (tecla) => {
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
    });
  }
}
