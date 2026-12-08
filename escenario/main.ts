import "./style.css";
import { Motor } from "./motor.ts";
import { crearJuego, leerOpcionesJuego } from "./juegos/index.ts";

const juego = document.querySelector<HTMLElement>("#juego");

if (!juego) {
  throw new Error("No se encontró el elemento principal del juego.");
}

const parametros = new URLSearchParams(window.location.search);
const nombre = parametros.get("juego") ?? "circulos";
const motor = new Motor(juego);
void motor.iniciar(crearJuego(nombre, leerOpcionesJuego(parametros)));

import.meta.hot?.dispose(() => {
  motor.destruir();
});
