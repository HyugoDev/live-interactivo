import { WebSocket, WebSocketServer } from "ws";
import { EventoLiveSchema, type EventoLive } from "../escenario/eventos.ts";

const PUERTO = Number(process.env.EMULADOR_PUERTO ?? 3001);
const MAX_USUARIOS = 24;
const usuarios: string[] = [];
let siguienteUsuario = 1;
const servidor = new WebSocketServer({ host: "127.0.0.1", port: PUERTO });

servidor.on("listening", () => {
  console.info(`Emulador escuchando en ws://127.0.0.1:${PUERTO}`);
  programarEntrada();
  programarEventoAleatorio();
});

servidor.on("connection", (cliente) => {
  cliente.on("error", (error) => {
    console.warn("Conexión del emulador cerrada con error.", error);
  });

  for (const usuario of usuarios) {
    cliente.send(
      JSON.stringify(EventoLiveSchema.parse({ tipo: "entra", usuario })),
    );
  }
});

servidor.on("error", (error) => {
  console.error("No se pudo iniciar el emulador WebSocket.", error);
  process.exitCode = 1;
});

function emitir(evento: EventoLive): void {
  const validado = EventoLiveSchema.parse(evento);
  const mensaje = JSON.stringify(validado);
  for (const cliente of servidor.clients) {
    if (cliente.readyState === WebSocket.OPEN) {
      cliente.send(mensaje);
    }
  }
  console.info("Evento emulado:", validado);
}

function programarEntrada(): void {
  if (usuarios.length < MAX_USUARIOS) {
    const usuario = `Invitado${String(siguienteUsuario).padStart(2, "0")}`;
    siguienteUsuario += 1;
    usuarios.push(usuario);
    emitir({ tipo: "entra", usuario });
  }
  setTimeout(programarEntrada, usuarios.length < 8 ? 900 : 4500);
}

function programarEventoAleatorio(): void {
  if (usuarios.length > 0) {
    const usuario = usuarios[Math.floor(Math.random() * usuarios.length)];
    const dado = Math.random();
    if (dado < 0.45) {
      emitir({
        tipo: "comentario",
        usuario,
        texto: [
          "¡Vamos!",
          "Aguante el chat",
          "Que gane el mejor",
          "Qué batalla",
        ][Math.floor(Math.random() * 4)],
      });
    } else if (dado < 0.8) {
      emitir({ tipo: "regalo", usuario, regalo: "rose", cantidad: 1 });
    } else {
      emitir({ tipo: "regalo", usuario, regalo: "galaxy", cantidad: 1 });
    }
  }
  setTimeout(programarEventoAleatorio, 2800 + Math.random() * 2200);
}
