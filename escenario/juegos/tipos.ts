import type { EventoLive } from "../eventos.ts";
import type { Motor } from "../motor.ts";

export interface Juego {
  nombre: string;
  iniciar(motor: Motor): void;
  alEvento(evento: EventoLive): void;
  actualizar(dt: number): void;
  usuarioParaPrueba?(): string | undefined;
}
