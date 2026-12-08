import type { EventoLive } from "../eventos.ts";
import type { Motor } from "../motor.ts";

export interface OpcionesJuego {
  duracionRonda?: number;
  maxParticipantes?: number;
  audio?: boolean;
}

export interface Juego {
  nombre: string;
  titulo?: string;
  iniciar(motor: Motor): void;
  alEvento(evento: EventoLive): void;
  actualizar(dt: number): void;
  usuarioParaPrueba?(): string | undefined;
  destruir?(): void;
}
