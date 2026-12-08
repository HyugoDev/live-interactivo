import { crearJuegoCirculos } from "./circulos/index.ts";
import type { Juego, OpcionesJuego } from "./tipos.ts";

const juegos: Record<string, (opciones?: OpcionesJuego) => Juego> = {
  circulos: crearJuegoCirculos,
};

function leerEnteroEnRango(
  valor: string | null,
  minimo: number,
  maximo: number,
): number | undefined {
  if (!valor) {
    return undefined;
  }
  const limpio = valor.trim();
  if (!/^\d+$/.test(limpio)) {
    return undefined;
  }
  const numero = Number(limpio);
  if (!Number.isSafeInteger(numero) || numero <= 0) {
    return undefined;
  }
  return Math.max(minimo, Math.min(maximo, numero));
}

function leerAudioHabilitado(valor: string | null): boolean {
  if (!valor) {
    return true;
  }
  const limpio = valor.trim().toLowerCase();
  return limpio !== "0" && limpio !== "false" && limpio !== "off";
}

export function leerOpcionesJuego(
  origen: string | URLSearchParams = window.location.search,
): OpcionesJuego {
  const parametros =
    origen instanceof URLSearchParams ? origen : new URLSearchParams(origen);
  return {
    duracionRonda: leerEnteroEnRango(parametros.get("duracion"), 5, 3600),
    maxParticipantes: leerEnteroEnRango(parametros.get("max"), 1, 100),
    audio: leerAudioHabilitado(parametros.get("audio")),
  };
}

export function crearJuego(nombre: string, opciones?: OpcionesJuego): Juego {
  const fabrica = juegos[nombre];
  if (!fabrica) {
    throw new Error(`No existe el juego "${nombre}".`);
  }
  return fabrica(opciones);
}
