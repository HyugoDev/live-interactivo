import { Container, Graphics } from "pixi.js";
import {
  HudLive,
  formatearNotaRonda,
  type EntradaMarcador,
  type ItemGuiaHud,
} from "../../hud.ts";
import { ANCHO } from "../../motor.ts";
import type { ResultadoClasificacion } from "./estado.ts";

const RADAR_X = 16;
const RADAR_Y = 14;
const RADAR_TAMANO = 84;

const GUIA_COMANDOS: readonly ItemGuiaHud[] = [
  {
    color: 0x8ac7ff,
    titulo: "Entrar al LIVE",
    detalle: "Aparece tu célula (o cola)",
  },
  {
    color: 0xf5dce1,
    titulo: "Comentar",
    detalle: "Mensaje en el chat en vivo",
  },
  {
    color: 0xff4b69,
    titulo: "Rosa / Corazón",
    detalle: "Impulso hacia presa cercana",
  },
  {
    color: 0xffd26f,
    titulo: "Galaxia / Planeta",
    detalle: "Lluvia de puntos de masa",
  },
  {
    color: 0x63ee96,
    titulo: "Dona / Café",
    detalle: "Escudo antivirus + masa",
  },
  {
    color: 0xff9b54,
    titulo: "Corona / León",
    detalle: "Furia + onda · Combos ×N",
  },
];

export interface CelulaRadar {
  usuario: string;
  vida: number;
  x: number;
  y: number;
  radio: number;
  color: number;
}

export interface VirusRadar {
  x: number;
  y: number;
}

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.max(minimo, Math.min(maximo, valor));
}

export class HudCirculos {
  private readonly hud: HudLive;
  private readonly radarPuntos = new Graphics();
  private readonly filasMarcadorBuffer: EntradaMarcador[] = Array.from(
    { length: 10 },
    () => ({ usuario: "", valor: 0 }),
  );

  constructor(
    private readonly mapaAncho: number,
    duracionRonda: number,
    centroVistaY: number,
  ) {
    this.hud = new HudLive({
      etiquetaMetrica: "Masa",
      notaGuia: formatearNotaRonda(duracionRonda),
      centroBannerY: centroVistaY,
      guia: GUIA_COMANDOS,
    });
  }

  montar(escenario: Container): void {
    this.hud.montar(escenario);

    const fondoRadar = new Graphics()
      .roundRect(RADAR_X, RADAR_Y, RADAR_TAMANO, RADAR_TAMANO, 8)
      .fill({ color: 0x0b1014, alpha: 0.82 })
      .stroke({ color: 0x52636b, width: 1, alpha: 0.5 });
    this.radarPuntos.position.set(RADAR_X, RADAR_Y);
    escenario.addChild(fondoRadar, this.radarPuntos);
  }

  actualizarContador(texto: string): void {
    this.hud.actualizarContador(texto);
  }

  mostrarEstado(texto: string): void {
    this.hud.mostrarEstado(texto);
  }

  actualizarMarcador(
    top: readonly ResultadoClasificacion[],
    usuarioResaltado?: string,
    victorias?: ReadonlyMap<string, number>,
  ): void {
    const cantidad = Math.min(top.length, this.filasMarcadorBuffer.length);
    for (let i = 0; i < cantidad; i += 1) {
      this.filasMarcadorBuffer[i].usuario = top[i].usuario;
      this.filasMarcadorBuffer[i].valor = top[i].masa;
      this.filasMarcadorBuffer[i].victorias =
        victorias?.get(top[i].usuario) ?? 0;
    }
    this.hud.actualizarMarcador(
      this.filasMarcadorBuffer.slice(0, cantidad),
      usuarioResaltado,
    );
    if (victorias) {
      this.hud.actualizarVictorias(victorias);
    }
  }

  mostrarCombo(texto: string, color = 0xffd26f): void {
    this.hud.mostrarCombo(texto, color);
  }

  agregarComentario(usuario: string, texto: string, color = 0xf5dce1): void {
    this.hud.agregarMensaje(usuario, texto, color);
  }

  mostrarGanador(
    ganador: string | null,
    segundosRestantes: number,
    victoriasGanador = 0,
  ): void {
    this.hud.mostrarGanador(ganador, segundosRestantes, victoriasGanador);
  }

  ocultarGanador(): void {
    this.hud.ocultarGanador();
  }

  actualizarRadar(
    virus: readonly VirusRadar[],
    jugadores: readonly CelulaRadar[],
    usuarioLider: string | undefined,
    camaraX: number,
    camaraY: number,
    zoom: number,
  ): void {
    const escala = RADAR_TAMANO / this.mapaAncho;
    const g = this.radarPuntos;
    g.clear();

    for (let i = 0; i < virus.length; i += 1) {
      const v = virus[i];
      g.circle(v.x * escala, v.y * escala, 1.8).fill({
        color: 0x63ee96,
        alpha: 0.7,
      });
    }

    for (let i = 0; i < jugadores.length; i += 1) {
      const c = jugadores[i];
      if (c.vida <= 0) {
        continue;
      }
      const esLider = c.usuario === usuarioLider;
      const radioPunto = esLider
        ? 3.4
        : Math.max(1.8, Math.min(3, c.radio * escala * 1.4));
      g.circle(c.x * escala, c.y * escala, radioPunto).fill({
        color: esLider ? 0xffd26f : c.color,
        alpha: 0.95,
      });
    }

    const vistaAncho = (ANCHO / zoom) * escala;
    const vistaAlto = (550 / zoom) * escala;
    const vistaX = limitar(
      camaraX * escala - vistaAncho * 0.5,
      0,
      RADAR_TAMANO - vistaAncho,
    );
    const vistaY = limitar(
      camaraY * escala - vistaAlto * 0.5,
      0,
      RADAR_TAMANO - vistaAlto,
    );
    g.rect(vistaX, vistaY, vistaAncho, vistaAlto).stroke({
      color: 0xfff1f4,
      width: 1,
      alpha: 0.55,
    });
  }

  destruir(): void {
    this.hud.destruir();
  }
}
