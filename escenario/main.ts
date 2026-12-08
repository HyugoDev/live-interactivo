import "./style.css";
import { Motor } from "./motor.ts";
import { crearJuego } from "./juegos/index.ts";

const juego = document.querySelector<HTMLElement>("#juego");

if (!juego) {
  throw new Error("No se encontró el elemento principal del juego.");
}

const nombre =
  new URLSearchParams(window.location.search).get("juego") ?? "circulos";
const motor = new Motor(juego);
void motor.iniciar(crearJuego(nombre));
