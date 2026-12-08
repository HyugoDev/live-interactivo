import type { EventoLive } from "../escenario/eventos.ts";

export type EventoEntrada = Extract<EventoLive, { tipo: "entra" }>;

export const MAX_ROSTER = 200;

export class RosterLive {
  private readonly entradas = new Map<string, EventoEntrada>();

  constructor(private readonly limite = MAX_ROSTER) {}

  registrar(evento: EventoLive): void {
    if (evento.tipo !== "entra") {
      return;
    }

    const existente = this.entradas.get(evento.usuario);
    if (existente) {
      if (evento.avatar && existente.avatar !== evento.avatar) {
        this.entradas.set(evento.usuario, evento);
      }
      return;
    }

    if (this.entradas.size >= this.limite) {
      return;
    }

    this.entradas.set(evento.usuario, evento);
  }

  obtenerEntradas(): EventoEntrada[] {
    return Array.from(this.entradas.values());
  }
}
