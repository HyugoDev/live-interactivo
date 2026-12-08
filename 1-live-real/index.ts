import "dotenv/config";
import {
  ControlEvent,
  TikTokLiveConnection,
  WebcastEvent,
} from "tiktok-live-connector";
import { WebSocket, WebSocketServer } from "ws";
import { EventoLiveSchema, type EventoLive } from "../escenario/eventos.ts";

const PUERTO = Number(process.env.LIVE_WS_PUERTO ?? 3001);
const usuarioLive =
  leerUsuario(process.argv.slice(2)) ?? process.env.TIKTOK_USER;

if (!usuarioLive) {
  console.error(
    "Indica el live con --usuario <nombre> o define TIKTOK_USER en .env.",
  );
  process.exitCode = 1;
} else {
  iniciarConector(usuarioLive);
}

function iniciarConector(usuario: string): void {
  const servidor = new WebSocketServer({ port: PUERTO });
  const detener = new AbortController();
  process.once("SIGINT", () => detener.abort());
  process.once("SIGTERM", () => detener.abort());

  servidor.on("connection", (cliente) => {
    cliente.on("error", (error) => {
      console.warn("Se cerró una conexión del juego con error.", error);
    });
  });
  servidor.on("error", (error) => {
    console.error("No se pudo iniciar el WebSocket del live.", error);
    detener.abort();
    process.exitCode = 1;
  });
  servidor.on("listening", () => {
    console.info(`Puente LIVE listo en ws://localhost:${PUERTO}`);
  });

  void conectarAlLive(usuario, servidor, detener.signal).finally(() => {
    for (const cliente of servidor.clients) {
      cliente.close(1001, "Servidor detenido");
    }
    servidor.close();
  });
}

async function conectarAlLive(
  usuario: string,
  servidor: WebSocketServer,
  senal: AbortSignal,
): Promise<void> {
  while (!senal.aborted) {
    const conexion = new TikTokLiveConnection(usuario, {});
    let cancelarEspera = (): void => {};
    const esperarDesconexion = new Promise<void>((resolver) => {
      cancelarEspera = (): void => resolver();
      conexion.on(ControlEvent.DISCONNECTED, ({ code, reason }) => {
        console.warn(`TikTok desconectó (${code}): ${reason ?? "sin motivo"}`);
        resolver();
      });
      conexion.on(ControlEvent.ERROR, (error) => {
        console.error("Error en la conexión de TikTok LIVE.", error);
        resolver();
      });
      conexion.on(WebcastEvent.STREAM_END, () => {
        console.info("Terminó el LIVE. Se intentará conectar de nuevo.");
        resolver();
      });
      senal.addEventListener("abort", cancelarEspera, { once: true });
    });

    escucharEventos(conexion, servidor);

    try {
      const estado = await conexion.connect();
      console.info(`Conectado al live ${usuario}, sala ${estado.roomId}.`);
      await esperarDesconexion;
    } catch (error) {
      console.error(`No se pudo conectar al live ${usuario}.`, error);
    } finally {
      senal.removeEventListener("abort", cancelarEspera);
      try {
        await conexion.disconnect();
      } catch (error) {
        console.error(
          "No se pudo cerrar limpiamente la conexión de TikTok.",
          error,
        );
      }
    }

    if (!senal.aborted) {
      console.info("Nuevo intento de conexión en 5 segundos.");
      await esperarReintento(senal, 5000);
    }
  }
}

function escucharEventos(
  conexion: TikTokLiveConnection,
  servidor: WebSocketServer,
): void {
  conexion.on(WebcastEvent.MEMBER, (evento) => {
    const nombre = nombreUsuario(evento.user);
    if (!nombre) {
      return;
    }
    const avatar = evento.user?.avatarThumb?.urlList[0];
    emitir(
      servidor,
      avatar
        ? { tipo: "entra", usuario: nombre, avatar }
        : { tipo: "entra", usuario: nombre },
    );
  });

  conexion.on(WebcastEvent.CHAT, (evento) => {
    const nombre = nombreUsuario(evento.user);
    if (nombre) {
      emitir(servidor, {
        tipo: "comentario",
        usuario: nombre,
        texto: evento.content,
      });
    }
  });

  conexion.on(WebcastEvent.GIFT, (evento) => {
    if (evento.gift?.type === 1 && evento.repeatEnd !== 1) {
      return;
    }

    const nombre = nombreUsuario(evento.user);
    if (!nombre) {
      return;
    }

    emitir(servidor, {
      tipo: "regalo",
      usuario: nombre,
      regalo:
        evento.gift?.name || String(evento.giftId || "regalo desconocido"),
      cantidad: Math.max(1, evento.repeatCount || 1),
    });
  });
}

function nombreUsuario(
  usuario: { displayId?: string; nickname?: string } | undefined,
): string | undefined {
  const nombre = usuario?.displayId?.trim() || usuario?.nickname?.trim();
  return nombre || undefined;
}

function emitir(servidor: WebSocketServer, evento: EventoLive): void {
  const validacion = EventoLiveSchema.safeParse(evento);
  if (!validacion.success) {
    console.warn(
      "TikTok entregó un evento que no cumple el contrato.",
      validacion.error.issues,
    );
    return;
  }

  const mensaje = JSON.stringify(validacion.data);
  for (const cliente of servidor.clients) {
    if (cliente.readyState === WebSocket.OPEN) {
      cliente.send(mensaje);
    }
  }
}

function leerUsuario(argumentos: string[]): string | undefined {
  for (let i = 0; i < argumentos.length; i += 1) {
    const argumento = argumentos[i];
    if (argumento === "--usuario") {
      return argumentos[i + 1]?.trim() || undefined;
    }
    if (argumento.startsWith("--usuario=")) {
      return argumento.slice("--usuario=".length).trim() || undefined;
    }
  }
  return undefined;
}

function esperarReintento(senal: AbortSignal, demora: number): Promise<void> {
  return new Promise((resolver) => {
    const cancelar = (): void => {
      clearTimeout(temporizador);
      resolver();
    };
    const temporizador = setTimeout(() => {
      senal.removeEventListener("abort", cancelar);
      resolver();
    }, demora);
    senal.addEventListener("abort", cancelar, { once: true });
  });
}
