import { crearJuegoCirculos } from "./circulos/index.ts";
import type { Juego } from "./tipos.ts";

const juegos: Record<string, () => Juego> = {
  circulos: crearJuegoCirculos,
};

export function crearJuego(nombre: string): Juego {
  const fabrica = juegos[nombre];
  if (!fabrica) {
    throw new Error(`No existe el juego "${nombre}".`);
  }
  return fabrica();
}
