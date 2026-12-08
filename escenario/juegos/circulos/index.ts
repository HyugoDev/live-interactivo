import { gsap } from "gsap";
import { Assets, Container, Graphics, Sprite, Text, Texture } from "pixi.js";
import type { EventoLive } from "../../eventos.ts";
import { ANCHO, Motor } from "../../motor.ts";
import type { Juego } from "../tipos.ts";
import {
  DURACION_FIN_RONDA,
  DURACION_RONDA,
  MASA_INICIAL,
  MASA_MAXIMA,
  MAX_CELULAS_POR_JUGADOR,
  MAX_JUGADORES,
  agregarCombatiente,
  actualizarFinRonda,
  calcularClasificacion,
  calcularMasaAbsorbida,
  calcularRadioVisual,
  crearEstadoRonda,
  limitarPosicionAlMapa,
  perderMasa,
  puedeAbsorber,
  repartirMasa,
  type Combatiente,
  type EstadoRonda,
} from "./estado.ts";
import {
  GrillaComida,
  actualizarVelocidadIA,
  buscarPresaViable,
  type CelulaIA,
  type ComidaIA,
  type VirusIA,
} from "./ia.ts";

const MAPA_ANCHO = 1800;
const MAPA_ALTO = 1800;
const CENTRO_MAPA_X = MAPA_ANCHO / 2;
const CENTRO_MAPA_Y = MAPA_ALTO / 2;
const CENTRO_VISTA_X = ANCHO / 2;
const CENTRO_VISTA_Y = 415;
const CANTIDAD_COMIDA = 520;
const MASA_COMIDA = 2;
const RADIO_COMIDA = 3.2;
const CANTIDAD_VIRUS = 14;
const RADIO_VIRUS = 52;
const MASA_MINIMA_VIRUS = 400;
const CANTIDAD_PELLETS_GALAXIA = 36;
const DEMORA_REAPARICION = 1.2;
const COLOR_CUADRICULA = 0x52636b;
const COLORES = [0xff4b69, 0xff9b54, 0xff397e, 0xffc857, 0xf45c8b, 0xff6d42];
const COLORES_COMIDA = [0xffd26f, 0xff9b54, 0xffc857, 0x91e2c1, 0x8ac7ff];
const REGALOS = {
  rose: "rosa",
  rosa: "rosa",
  galaxy: "galaxia",
  galaxia: "galaxia",
} as const;

const RADAR_X = 16;
const RADAR_Y = 14;
const RADAR_TAMANO = 84;
const MAX_LINEAS_CHAT = 6;

const GUIA_COMANDOS = [
  {
    color: 0x8ac7ff,
    titulo: "Entrar al LIVE",
    detalle: "Aparece tu célula con avatar",
  },
  {
    color: 0xf5dce1,
    titulo: "Comentar",
    detalle: "Mensaje en el chat en vivo",
  },
  {
    color: 0xff4b69,
    titulo: "Regalo Rosa",
    detalle: "Impulso hacia presa cercana",
  },
  {
    color: 0xffd26f,
    titulo: "Regalo Galaxia",
    detalle: "Lluvia de 36 puntos de masa",
  },
  {
    color: 0x63ee96,
    titulo: "Virus verdes",
    detalle: "Dividen grandes · tapan chicas",
  },
  {
    color: 0xff9b54,
    titulo: "Absorber rival",
    detalle: "Requiere +25% de masa",
  },
] as const;

interface Participante {
  usuario: string;
  avatar?: string;
  color: number;
  bajas: number;
  reapareceEn: number;
}

interface JugadorCirculo extends Combatiente, CelulaIA {
  avatar?: string;
  color: number;
  vista: Container;
  circulo: Graphics;
  contorno: Graphics;
  nombre: Text;
  mascara?: Graphics;
  retrato?: Sprite;
  radioDibujado: number;
  fusionada: boolean;
  proximoRastro: number;
}

interface ComidaArena extends ComidaIA {
  id: number;
  vista: Graphics;
}

interface VirusArena extends VirusIA {
  vista: Graphics;
}

interface LineaChatMensaje {
  texto: string;
  color: number;
}

function crearTexto(
  texto: string,
  tamano: number,
  color: string,
  negrita = false,
): Text {
  return new Text({
    text: texto,
    style: {
      fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif',
      fontSize: tamano,
      fontWeight: negrita ? "700" : "400",
      fill: color,
    },
  });
}

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.max(minimo, Math.min(maximo, valor));
}

function reflejarEnMapa(valor: number, minimo: number, maximo: number): number {
  if (valor < minimo) {
    return Math.min(maximo, minimo + (minimo - valor));
  }
  if (valor > maximo) {
    return Math.max(minimo, maximo - (valor - maximo));
  }
  return valor;
}

export class JuegoCirculos implements Juego {
  readonly nombre = "circulos";
  private readonly estado: EstadoRonda<JugadorCirculo> = crearEstadoRonda();
  private readonly participantes = new Map<string, Participante>();
  private readonly capaMundo = new Container();
  private readonly capaComida = new Container();
  private readonly capaArena = new Container();
  private readonly capaVirus = new Container();
  private readonly capaEfectos = new Container();
  private readonly coronaLider = new Graphics();
  private readonly radarPuntos = new Graphics();
  private readonly grillaComida = new GrillaComida(
    MAPA_ANCHO,
    MAPA_ALTO,
    CANTIDAD_COMIDA,
  );
  private readonly comida: ComidaArena[] = [];
  private readonly virus: VirusArena[] = [];
  private readonly mensajes: LineaChatMensaje[] = [];
  private readonly lineasChat: Text[] = [];
  private readonly filasMarcador: Text[] = [];
  private readonly masasMarcador: Text[] = [];
  private readonly contador = crearTexto(
    "Esperando al chat",
    12.5,
    "#ff9bad",
    true,
  );
  private readonly estadoTexto = crearTexto("", 10.5, "#b9c6cc");
  private readonly tituloMarcador = crearTexto("Top 10", 10.5, "#b9c6cc", true);
  private readonly etiquetaMasa = crearTexto("Masa", 10.5, "#8ca0a8", true);
  private readonly bannerGanador = new Container();
  private readonly tituloGanador = crearTexto("", 30, "#ffd26f", true);
  private readonly cuentaRegresiva = crearTexto("", 15, "#fff1f4");
  private tiempoRonda = DURACION_RONDA;
  private tiempoJuego = 0;
  private proximaActualizacionHUD = 0;
  private proximaActualizacionRadar = 0;
  private siguienteIdCelula = 1;
  private indiceOla = 0;
  private usuarioReciente?: string;
  private usuarioCamara?: string;
  private usuarioLider?: string;
  private camaraHasta = 0;
  private camaraX = CENTRO_MAPA_X;
  private camaraY = CENTRO_MAPA_Y;
  private zoom = 1;
  private ultimoSegundo = -1;
  private segundoCuenta = -1;

  iniciar(motor: Motor): void {
    this.construirEscena(motor);
  }

  alEvento(evento: EventoLive): void {
    this.usuarioReciente = evento.usuario;

    if (evento.tipo === "entra") {
      this.agregarParticipante(evento.usuario, evento.avatar);
      return;
    }

    if (evento.tipo === "comentario") {
      this.agregarComentario(evento.usuario, evento.texto, 0xf5dce1);
      return;
    }

    if (this.estado.terminada) {
      this.agregarComentario(
        "Arena",
        `${evento.usuario} envió ${evento.regalo} durante el descanso`,
        0xd9a8b2,
      );
      return;
    }
    this.procesarRegalo(evento.usuario, evento.regalo, evento.cantidad);
  }

  actualizar(dt: number): void {
    const delta = limitar(dt, 0, 0.05);
    this.tiempoJuego += delta;

    for (let i = 0; i < this.virus.length; i += 1) {
      this.virus[i].vista.rotation += 0.16 * delta;
    }

    if (this.estado.terminada) {
      this.actualizarDescanso(delta);
      this.actualizarCamara(delta);
      this.actualizarRadar();
      return;
    }

    if (this.participantes.size > 0) {
      this.tiempoRonda = Math.max(0, this.tiempoRonda - delta);
    }
    this.moverJugadores(delta);
    this.recolectarComida();
    this.comprobarVirus();
    this.comprobarChoques();
    this.aplicarPerdidaDeMasa(delta);
    this.actualizarReapariciones();
    this.limpiarCelulasMuertas();
    if (this.participantes.size > 0 && this.tiempoRonda === 0) {
      this.terminarRonda();
    }
    this.actualizarCamara(delta);
    this.actualizarCoronaLider();
    this.actualizarInterfaz();
    this.actualizarRadar();
  }

  usuarioParaPrueba(): string | undefined {
    return this.usuarioReciente;
  }

  private construirEscena(motor: Motor): void {
    const escenario = motor.escena;
    const fondoMundo = new Graphics()
      .rect(0, 0, MAPA_ANCHO, MAPA_ALTO)
      .fill({ color: 0x182126 });
    const cuadricula = new Graphics();
    for (let x = 0; x <= MAPA_ANCHO; x += 100) {
      cuadricula.moveTo(x, 0).lineTo(x, MAPA_ALTO);
    }
    for (let y = 0; y <= MAPA_ALTO; y += 100) {
      cuadricula.moveTo(0, y).lineTo(MAPA_ANCHO, y);
    }
    cuadricula.stroke({ color: COLOR_CUADRICULA, width: 1, alpha: 0.24 });
    const paredes = new Graphics()
      .rect(0, 0, MAPA_ANCHO, MAPA_ALTO)
      .stroke({ color: 0xff6682, width: 8, alpha: 0.9 });

    this.capaArena.sortableChildren = true;
    this.coronaLider
      .poly([-12, 4, -14, -8, -5, -2, 0, -12, 5, -2, 14, -8, 12, 4])
      .fill({ color: 0xffd26f })
      .stroke({ color: 0x10191d, width: 2 });
    this.coronaLider.visible = false;

    this.capaMundo.addChild(
      fondoMundo,
      cuadricula,
      paredes,
      this.capaComida,
      this.capaArena,
      this.capaVirus,
      this.capaEfectos,
    );
    this.capaEfectos.addChild(this.coronaLider);
    escenario.addChild(this.capaMundo);

    const pildoraEstado = new Graphics()
      .roundRect(174, 14, 192, 48, 12)
      .fill({ color: 0x0b1014, alpha: 0.82 })
      .stroke({ color: 0x52636b, width: 1, alpha: 0.5 });

    this.contador.anchor.set(0.5);
    this.contador.position.set(CENTRO_VISTA_X, 27);
    this.estadoTexto.anchor.set(0.5);
    this.estadoTexto.position.set(CENTRO_VISTA_X, 46);
    escenario.addChild(pildoraEstado, this.contador, this.estadoTexto);

    this.construirRadar(escenario);
    this.construirMarcador(escenario);
    this.construirPanelInferior(escenario);
    this.construirBanner(escenario);
    for (let i = 0; i < CANTIDAD_COMIDA; i += 1) {
      this.crearComida(i);
    }
    for (let i = 0; i < CANTIDAD_VIRUS; i += 1) {
      this.crearVirus();
    }
    this.actualizarCamara(1);
    this.actualizarRadar();
  }

  private construirRadar(escenario: Container): void {
    const fondo = new Graphics()
      .roundRect(RADAR_X, RADAR_Y, RADAR_TAMANO, RADAR_TAMANO, 8)
      .fill({ color: 0x0b1014, alpha: 0.82 })
      .stroke({ color: 0x52636b, width: 1, alpha: 0.5 });
    this.radarPuntos.position.set(RADAR_X, RADAR_Y);
    escenario.addChild(fondo, this.radarPuntos);
  }

  private construirMarcador(escenario: Container): void {
    const fondo = new Graphics()
      .roundRect(376, 14, 148, 179, 10)
      .fill({ color: 0x0b1014, alpha: 0.84 })
      .stroke({ color: 0x52636b, width: 1, alpha: 0.5 })
      .rect(386, 37, 128, 1)
      .fill({ color: 0x52636b, alpha: 0.35 });
    this.tituloMarcador.position.set(386, 20);
    this.etiquetaMasa.anchor.set(1, 0);
    this.etiquetaMasa.position.set(514, 20);
    escenario.addChild(fondo, this.tituloMarcador, this.etiquetaMasa);
    for (let i = 0; i < 10; i += 1) {
      const y = 42 + i * 14.5;
      const fila = crearTexto("", 10.5, "#ffffff");
      fila.tint = 0xdce8eb;
      fila.position.set(386, y);
      const masa = crearTexto("", 10.5, "#ffffff", true);
      masa.tint = 0xdce8eb;
      masa.anchor.set(1, 0);
      masa.position.set(514, y);
      this.filasMarcador.push(fila);
      this.masasMarcador.push(masa);
      escenario.addChild(fila, masa);
    }
  }

  private construirPanelInferior(escenario: Container): void {
    const panel = new Graphics()
      .roundRect(12, 636, 516, 308, 12)
      .fill({ color: 0x0b1014, alpha: 0.86 })
      .stroke({ color: 0x52636b, width: 1, alpha: 0.45 })
      .rect(24, 662, 492, 1)
      .fill({ color: 0x52636b, alpha: 0.3 })
      .rect(24, 762, 492, 1)
      .fill({ color: 0x6a2638, alpha: 0.65 });

    const tituloGuia = crearTexto("Cómo jugar", 11.5, "#ff9bad", true);
    tituloGuia.position.set(24, 643);
    const notaGuia = crearTexto("Rondas de 3 min", 10, "#9ab0b8");
    notaGuia.anchor.set(1, 0);
    notaGuia.position.set(516, 645);
    escenario.addChild(panel, tituloGuia, notaGuia);

    for (let i = 0; i < GUIA_COMANDOS.length; i += 1) {
      const item = GUIA_COMANDOS[i];
      const col = i % 2;
      const fila = Math.floor(i / 2);
      const x = col === 0 ? 24 : 276;
      const y = 669 + fila * 29;

      panel
        .circle(x + 5, y + 7, 4.5)
        .fill({ color: item.color, alpha: 0.95 })
        .stroke({ color: 0x0b1014, width: 1 });

      const tituloItem = crearTexto(item.titulo, 10.5, "#fff1f4", true);
      tituloItem.position.set(x + 15, y);
      const detalleItem = crearTexto(item.detalle, 9.5, "#b9c6cc");
      detalleItem.position.set(x + 15, y + 12);
      escenario.addChild(tituloItem, detalleItem);
    }

    const tituloChat = crearTexto("Chat de la arena", 11.5, "#ff9bad", true);
    tituloChat.position.set(24, 770);
    escenario.addChild(tituloChat);
    for (let i = 0; i < MAX_LINEAS_CHAT; i += 1) {
      const linea = crearTexto("", 12, "#ffffff");
      linea.tint = 0xf5dce1;
      linea.position.set(24, 792 + i * 23);
      linea.alpha = 0.45 + ((MAX_LINEAS_CHAT - i) / MAX_LINEAS_CHAT) * 0.55;
      this.lineasChat.push(linea);
      escenario.addChild(linea);
    }
  }

  private construirBanner(escenario: Container): void {
    const fondo = new Graphics()
      .roundRect(-205, -58, 410, 116, 18)
      .fill({ color: 0x10191d, alpha: 0.98 })
      .stroke({ color: 0xffc857, width: 3 });
    this.tituloGanador.anchor.set(0.5);
    this.tituloGanador.y = -12;
    this.cuentaRegresiva.anchor.set(0.5);
    this.cuentaRegresiva.y = 25;
    this.bannerGanador.addChild(
      fondo,
      this.tituloGanador,
      this.cuentaRegresiva,
    );
    this.bannerGanador.position.set(CENTRO_VISTA_X, CENTRO_VISTA_Y);
    this.bannerGanador.visible = false;
    escenario.addChild(this.bannerGanador);
  }

  private agregarParticipante(usuario: string, avatar?: string): void {
    if (
      this.participantes.has(usuario) ||
      this.participantes.size >= MAX_JUGADORES
    ) {
      return;
    }

    const participante: Participante = {
      usuario,
      avatar,
      color: COLORES[this.participantes.size % COLORES.length],
      bajas: 0,
      reapareceEn: 0,
    };
    this.participantes.set(usuario, participante);
    if (this.estado.terminada) {
      return;
    }

    const celula = this.crearCelula(
      participante,
      MASA_INICIAL,
      this.posicionInicial(),
      0,
    );
    if (!agregarCombatiente(this.estado, celula)) {
      this.destruirVistaCelula(celula);
      this.participantes.delete(usuario);
      return;
    }
    this.capaArena.addChild(celula.vista);
    this.mostrarEstado("Ronda en curso");
    this.actualizarInterfaz();
  }

  private crearCelula(
    participante: Participante,
    masa: number,
    posicion: { x: number; y: number },
    fusionDisponible: number,
  ): JugadorCirculo {
    const radio = calcularRadioVisual(masa);
    const vista = new Container();
    const circulo = new Graphics();
    const contorno = new Graphics();
    const nombre = crearTexto(
      participante.usuario.slice(0, 16),
      12,
      "#fff1f4",
      true,
    );
    nombre.anchor.set(0.5);
    const celula: JugadorCirculo = {
      id: this.siguienteIdCelula,
      usuario: participante.usuario,
      avatar: participante.avatar,
      vida: 1,
      masa,
      bajas: participante.bajas,
      x: posicion.x,
      y: posicion.y,
      vx: (Math.random() - 0.5) * 35,
      vy: (Math.random() - 0.5) * 35,
      color: participante.color,
      vista,
      circulo,
      contorno,
      nombre,
      radio,
      radioDibujado: -1,
      fusionDisponible,
      inmuneVirusHasta: 0,
      impulsoHasta: 0,
      fusionada: false,
      proximoRastro: 0,
    };
    this.siguienteIdCelula += 1;
    vista.label = participante.usuario;
    vista.position.set(celula.x, celula.y);
    vista.addChild(circulo, contorno, nombre);
    this.actualizarAspecto(celula, true);
    gsap.fromTo(
      vista.scale,
      { x: 0.2, y: 0.2 },
      { x: 1, y: 1, duration: 0.35, ease: "back.out(1.7)" },
    );
    if (participante.avatar) {
      void this.cargarAvatar(participante.avatar, celula);
    }
    return celula;
  }

  private async cargarAvatar(
    url: string,
    celula: JugadorCirculo,
  ): Promise<void> {
    try {
      const textura = await Assets.load<Texture>({
        src: url,
        parser: "texture",
      });
      if (!textura || !celula.vista.parent || celula.vida <= 0) {
        return;
      }

      const mascara = new Graphics();
      const retrato = new Sprite(textura);
      retrato.anchor.set(0.5);
      retrato.mask = mascara;
      celula.mascara = mascara;
      celula.retrato = retrato;
      celula.vista.addChildAt(mascara, 1);
      celula.vista.addChildAt(retrato, 2);
      this.actualizarAspecto(celula, true);
    } catch (error) {
      console.warn(`No se pudo cargar el avatar de ${celula.usuario}.`, error);
    }
  }

  private destruirVistaCelula(celula: JugadorCirculo): void {
    gsap.killTweensOf(celula.vista);
    gsap.killTweensOf(celula.vista.scale);
    if (celula.retrato) {
      celula.retrato.mask = null;
    }
    celula.vista.destroy({ children: true });
  }

  private posicionInicial(): { x: number; y: number } {
    const angulo = Math.random() * Math.PI * 2;
    const distancia = Math.sqrt(Math.random()) * 360;
    return {
      x: CENTRO_MAPA_X + Math.cos(angulo) * distancia,
      y: CENTRO_MAPA_Y + Math.sin(angulo) * distancia,
    };
  }

  private crearComida(id: number): void {
    const color = COLORES_COMIDA[id % COLORES_COMIDA.length];
    const vista = new Graphics()
      .circle(0, 0, RADIO_COMIDA)
      .fill({ color, alpha: 0.95 });
    const pellet: ComidaArena = {
      id,
      masa: MASA_COMIDA,
      x: 0,
      y: 0,
      vista,
    };
    this.reubicarComida(pellet);
    this.comida.push(pellet);
    this.capaComida.addChild(vista);
  }

  private reubicarComida(pellet: ComidaArena): void {
    pellet.x = 24 + Math.random() * (MAPA_ANCHO - 48);
    pellet.y = 24 + Math.random() * (MAPA_ALTO - 48);
    pellet.vista.position.set(pellet.x, pellet.y);
    this.grillaComida.actualizarPellet(pellet.id, pellet.x, pellet.y);
  }

  private crearVirus(): void {
    const vista = new Graphics();
    const puntas = 32;
    for (let i = 0; i < puntas; i += 1) {
      const angulo = (i / puntas) * Math.PI * 2;
      const radio = i % 2 === 0 ? RADIO_VIRUS : RADIO_VIRUS * 0.82;
      const x = Math.cos(angulo) * radio;
      const y = Math.sin(angulo) * radio;
      if (i === 0) {
        vista.moveTo(x, y);
      } else {
        vista.lineTo(x, y);
      }
    }
    vista
      .closePath()
      .fill({ color: 0x178b55, alpha: 0.72 })
      .stroke({ color: 0x8af0ac, width: 3, alpha: 0.9 });
    vista
      .circle(0, 0, RADIO_VIRUS * 0.65)
      .fill({ color: 0x25a967, alpha: 0.68 });
    const virus: VirusArena = {
      x: 0,
      y: 0,
      radio: RADIO_VIRUS,
      vista,
    };
    this.reubicarVirus(virus);
    this.virus.push(virus);
    this.capaVirus.addChild(vista);
  }

  private reubicarVirus(virus: VirusArena): void {
    for (let intento = 0; intento < 8; intento += 1) {
      const x = 110 + Math.random() * (MAPA_ANCHO - 220);
      const y = 110 + Math.random() * (MAPA_ALTO - 220);
      let libre = true;
      for (let i = 0; i < this.estado.jugadores.length; i += 1) {
        const c = this.estado.jugadores[i];
        if (c.vida <= 0 || c.masa < MASA_MINIMA_VIRUS) {
          continue;
        }
        const dx = c.x - x;
        const dy = c.y - y;
        const umbral = c.radio + virus.radio + 90;
        if (dx * dx + dy * dy < umbral * umbral) {
          libre = false;
          break;
        }
      }
      virus.x = x;
      virus.y = y;
      if (libre) {
        break;
      }
    }
    virus.vista.position.set(virus.x, virus.y);
  }

  private moverJugadores(dt: number): void {
    const celulas = this.estado.jugadores;
    for (let i = 0; i < celulas.length; i += 1) {
      const celula = celulas[i];
      if (celula.vida <= 0) {
        continue;
      }

      actualizarVelocidadIA(
        celula,
        celulas,
        this.virus,
        this.grillaComida,
        this.comida,
        MAPA_ANCHO,
        MAPA_ALTO,
        this.tiempoJuego,
        MASA_MINIMA_VIRUS,
        dt,
      );

      celula.x += celula.vx * dt;
      celula.y += celula.vy * dt;
      limitarPosicionAlMapa(celula, MAPA_ANCHO, MAPA_ALTO);
      celula.vista.position.set(celula.x, celula.y);

      const enImpulso = this.tiempoJuego < celula.impulsoHasta;
      const tinteObjetivo = enImpulso ? 0xffd26f : 0xffffff;
      if (celula.contorno.tint !== tinteObjetivo) {
        celula.contorno.tint = tinteObjetivo;
      }
      if (enImpulso && this.tiempoJuego >= celula.proximoRastro) {
        celula.proximoRastro = this.tiempoJuego + 0.18;
        this.crearOnda(celula.x, celula.y, 0xffd26f, 0.35, 2.2);
      }
    }
  }

  private recolectarComida(): void {
    const celulas = this.estado.jugadores;
    for (let c = 0; c < celulas.length; c += 1) {
      const celula = celulas[c];
      if (celula.vida <= 0 || celula.masa >= MASA_MAXIMA) {
        continue;
      }

      const alcance = celula.radio + RADIO_COMIDA;
      const alcanceCuad = alcance * alcance;
      const colMin = this.grillaComida.columnaDe(celula.x - alcance);
      const colMax = this.grillaComida.columnaDe(celula.x + alcance);
      const filaMin = this.grillaComida.filaDe(celula.y - alcance);
      const filaMax = this.grillaComida.filaDe(celula.y + alcance);

      for (let fila = filaMin; fila <= filaMax; fila += 1) {
        for (let col = colMin; col <= colMax; col += 1) {
          const indices = this.grillaComida.obtenerSector(col, fila);
          for (let i = indices.length - 1; i >= 0; i -= 1) {
            const pellet = this.comida[indices[i]];
            const dx = pellet.x - celula.x;
            const dy = pellet.y - celula.y;
            if (dx * dx + dy * dy < alcanceCuad) {
              celula.masa = calcularMasaAbsorbida(celula.masa, pellet.masa);
              this.actualizarAspecto(celula);
              this.reubicarComida(pellet);
            }
          }
        }
      }
    }
  }

  private comprobarVirus(): void {
    for (const celula of this.estado.jugadores) {
      if (
        celula.vida <= 0 ||
        celula.masa < MASA_MINIMA_VIRUS ||
        this.tiempoJuego < celula.inmuneVirusHasta
      ) {
        continue;
      }
      for (const virus of this.virus) {
        const dx = virus.x - celula.x;
        const dy = virus.y - celula.y;
        const radioContacto = celula.radio + virus.radio * 0.25;
        if (dx * dx + dy * dy >= radioContacto * radioContacto) {
          continue;
        }
        this.dividirPorVirus(celula);
        this.reubicarVirus(virus);
        gsap.fromTo(
          virus.vista.scale,
          { x: 0.2, y: 0.2 },
          { x: 1, y: 1, duration: 0.4, ease: "back.out(1.7)" },
        );
        break;
      }
    }
  }

  private dividirPorVirus(celula: JugadorCirculo): void {
    const participante = this.participantes.get(celula.usuario);
    if (!participante) {
      return;
    }
    const cantidadActual = this.contarCelulas(celula.usuario);
    const cantidadPartes = Math.min(
      8,
      MAX_CELULAS_POR_JUGADOR - cantidadActual + 1,
    );
    if (cantidadPartes < 2) {
      celula.inmuneVirusHasta = this.tiempoJuego + 3;
      return;
    }

    const masas = repartirMasa(celula.masa, cantidadPartes);
    const tiempoFusion = 22 + celula.masa * 0.008;
    celula.masa = masas[0];
    celula.fusionDisponible = this.tiempoJuego + tiempoFusion;
    celula.inmuneVirusHasta = this.tiempoJuego + 3;
    this.actualizarAspecto(celula, true);
    for (let i = 1; i < masas.length; i += 1) {
      const angulo = (i / masas.length) * Math.PI * 2;
      const fragmento = this.crearCelula(
        participante,
        masas[i],
        {
          x: celula.x + Math.cos(angulo) * celula.radio * 0.65,
          y: celula.y + Math.sin(angulo) * celula.radio * 0.65,
        },
        this.tiempoJuego + tiempoFusion,
      );
      fragmento.inmuneVirusHasta = this.tiempoJuego + 3;
      fragmento.vx = Math.cos(angulo) * 260;
      fragmento.vy = Math.sin(angulo) * 260;
      limitarPosicionAlMapa(fragmento, MAPA_ANCHO, MAPA_ALTO);
      this.estado.jugadores.push(fragmento);
      this.capaArena.addChild(fragmento.vista);
    }
    this.crearOnda(celula.x, celula.y, 0x63ee96);
    this.agregarComentario(
      "Arena",
      `${celula.usuario} chocó con un virus`,
      0x91e2c1,
    );
  }

  private comprobarChoques(): void {
    const celulas = this.estado.jugadores;
    for (let i = 0; i < celulas.length; i += 1) {
      const primera = celulas[i];
      if (primera.vida <= 0) {
        continue;
      }
      for (let j = i + 1; j < celulas.length; j += 1) {
        if (primera.vida <= 0) {
          break;
        }
        const segunda = celulas[j];
        if (segunda.vida <= 0 || primera.usuario === segunda.usuario) {
          continue;
        }
        const dx = segunda.x - primera.x;
        const dy = segunda.y - primera.y;
        const distancia = Math.sqrt(dx * dx + dy * dy);
        if (distancia >= primera.radio + segunda.radio) {
          continue;
        }
        if (
          puedeAbsorber(primera.masa, segunda.masa, primera.radio, distancia)
        ) {
          this.registrarBaja(primera, segunda);
        } else if (
          puedeAbsorber(segunda.masa, primera.masa, segunda.radio, distancia)
        ) {
          this.registrarBaja(segunda, primera);
        }
      }
    }

    this.fusionarFragmentos();
  }

  private fusionarFragmentos(): void {
    const celulas = this.estado.jugadores;
    for (let i = 0; i < celulas.length; i += 1) {
      const primera = celulas[i];
      if (primera.vida <= 0 || primera.fusionDisponible > this.tiempoJuego) {
        continue;
      }
      for (let j = i + 1; j < celulas.length; j += 1) {
        const segunda = celulas[j];
        if (
          segunda.vida <= 0 ||
          segunda.usuario !== primera.usuario ||
          segunda.fusionDisponible > this.tiempoJuego
        ) {
          continue;
        }
        const dx = segunda.x - primera.x;
        const dy = segunda.y - primera.y;
        const distanciaFusion = Math.min(primera.radio, segunda.radio) * 1.15;
        if (dx * dx + dy * dy >= distanciaFusion * distanciaFusion) {
          continue;
        }
        primera.masa = calcularMasaAbsorbida(primera.masa, segunda.masa);
        segunda.vida = 0;
        segunda.fusionada = true;
        segunda.vista.visible = false;
        this.actualizarAspecto(primera, true);
      }
    }
  }

  private registrarBaja(
    asesino: JugadorCirculo,
    eliminado: JugadorCirculo,
  ): void {
    const participanteAsesino = this.participantes.get(asesino.usuario);
    const participanteEliminado = this.participantes.get(eliminado.usuario);
    if (!participanteAsesino || !participanteEliminado) {
      return;
    }

    asesino.masa = calcularMasaAbsorbida(asesino.masa, eliminado.masa);
    asesino.bajas = ++participanteAsesino.bajas;
    eliminado.vida = 0;
    eliminado.vista.visible = false;
    this.actualizarAspecto(asesino, true);
    this.crearOnda(eliminado.x, eliminado.y, eliminado.color);
    gsap.fromTo(
      asesino.vista.scale,
      { x: 1.12, y: 1.12 },
      { x: 1, y: 1, duration: 0.25, ease: "back.out(1.7)" },
    );
    this.agregarComentario(
      "Arena",
      `${asesino.usuario} devoró a ${eliminado.usuario}`,
      0xff9bad,
    );

    if (!this.tieneCelulasVivas(eliminado.usuario)) {
      participanteEliminado.reapareceEn = this.tiempoJuego + DEMORA_REAPARICION;
    }
  }

  private aplicarPerdidaDeMasa(dt: number): void {
    for (const celula of this.estado.jugadores) {
      if (celula.vida <= 0) {
        continue;
      }
      const masaAnterior = celula.masa;
      celula.masa = perderMasa(celula.masa, dt);
      if (Math.abs(masaAnterior - celula.masa) >= 0.05) {
        this.actualizarAspecto(celula);
      }
    }
  }

  private actualizarReapariciones(): void {
    if (this.estado.terminada) {
      return;
    }
    for (const participante of this.participantes.values()) {
      if (
        participante.reapareceEn === 0 ||
        participante.reapareceEn > this.tiempoJuego ||
        this.tieneCelulasVivas(participante.usuario)
      ) {
        continue;
      }
      participante.reapareceEn = 0;
      this.agregarCelulaExistente(participante, MASA_INICIAL);
      this.mostrarEstado(`${participante.usuario} reapareció`);
    }
  }

  private agregarCelulaExistente(
    participante: Participante,
    masa: number,
  ): void {
    const celula = this.crearCelula(
      participante,
      masa,
      this.posicionInicial(),
      0,
    );
    this.estado.jugadores.push(celula);
    this.capaArena.addChild(celula.vista);
  }

  private limpiarCelulasMuertas(): void {
    const celulas = this.estado.jugadores;
    for (let i = celulas.length - 1; i >= 0; i -= 1) {
      const celula = celulas[i];
      if (celula.vida > 0) {
        continue;
      }
      this.destruirVistaCelula(celula);
      celulas.splice(i, 1);
    }
  }

  private procesarRegalo(
    usuario: string,
    regalo: string,
    cantidad: number,
  ): void {
    const tipo = REGALOS[regalo.trim().toLowerCase() as keyof typeof REGALOS];
    if (!tipo) {
      this.agregarComentario(
        "Arena",
        `${usuario} envió ${regalo}, sin efecto`,
        0xd9a8b2,
      );
      return;
    }
    const celula = this.buscarJugador(usuario);
    const participante = this.participantes.get(usuario);
    if (!celula || !participante) {
      this.agregarComentario(
        "Arena",
        `${usuario} necesita entrar para jugar`,
        0xd9a8b2,
      );
      return;
    }

    this.usuarioCamara = usuario;
    this.camaraHasta = this.tiempoJuego + 5;
    const fuerza = Math.min(cantidad, 8);
    if (tipo === "rosa") {
      const presa = buscarPresaViable(
        celula,
        this.estado.jugadores,
        this.virus,
        MAPA_ANCHO,
        MAPA_ALTO,
        this.tiempoJuego,
        650,
        MASA_MINIMA_VIRUS,
      );
      const dx = presa ? presa.x + presa.vx * 0.25 - celula.x : celula.vx;
      const dy = presa ? presa.y + presa.vy * 0.25 - celula.y : celula.vy;
      const distancia = Math.sqrt(dx * dx + dy * dy) || 1;
      celula.impulsoHasta =
        this.tiempoJuego + 2 + Math.min(cantidad - 1, 4) * 0.25;
      celula.vx += (dx / distancia) * (220 + fuerza * 24);
      celula.vy += (dy / distancia) * (220 + fuerza * 24);
      this.crearOnda(celula.x, celula.y, 0xffd26f);
      this.agregarComentario(
        "Arena",
        `${usuario} recibió impulso de rosa`,
        0xffd26f,
      );
      return;
    }

    for (let i = 0; i < CANTIDAD_PELLETS_GALAXIA; i += 1) {
      const pellet = this.comida[this.indiceOla % this.comida.length];
      this.indiceOla += 1;
      const angulo = Math.random() * Math.PI * 2;
      const distancia = Math.sqrt(Math.random()) * (180 + fuerza * 35);
      pellet.x = reflejarEnMapa(
        celula.x + Math.cos(angulo) * distancia,
        24,
        MAPA_ANCHO - 24,
      );
      pellet.y = reflejarEnMapa(
        celula.y + Math.sin(angulo) * distancia,
        24,
        MAPA_ALTO - 24,
      );
      pellet.vista.position.set(pellet.x, pellet.y);
      this.grillaComida.actualizarPellet(pellet.id, pellet.x, pellet.y);
    }
    this.crearOnda(celula.x, celula.y, 0xffd26f, 0.75, 6);
    this.crearOnda(celula.x, celula.y, 0x8ac7ff, 0.55, 3.8);
    this.agregarComentario(
      "Arena",
      `${usuario} dispersó pellets con una galaxia`,
      0xffd26f,
    );
  }

  private buscarJugador(usuario: string): JugadorCirculo | undefined {
    let resultado: JugadorCirculo | undefined;
    for (const celula of this.estado.jugadores) {
      if (
        celula.vida > 0 &&
        celula.usuario === usuario &&
        (!resultado || celula.masa > resultado.masa)
      ) {
        resultado = celula;
      }
    }
    return resultado;
  }

  private tieneCelulasVivas(usuario: string): boolean {
    return this.estado.jugadores.some(
      (celula) => celula.vida > 0 && celula.usuario === usuario,
    );
  }

  private contarCelulas(usuario: string): number {
    let cantidad = 0;
    for (const celula of this.estado.jugadores) {
      if (celula.vida > 0 && celula.usuario === usuario) {
        cantidad += 1;
      }
    }
    return cantidad;
  }

  private actualizarAspecto(celula: JugadorCirculo, forzar = false): void {
    const nuevoRadio = calcularRadioVisual(celula.masa);
    celula.radio = nuevoRadio;
    celula.vista.zIndex = celula.masa;
    if (!forzar && Math.abs(nuevoRadio - celula.radioDibujado) < 0.35) {
      return;
    }

    celula.radioDibujado = nuevoRadio;
    celula.circulo
      .clear()
      .circle(0, 0, nuevoRadio)
      .fill({ color: celula.color, alpha: celula.retrato ? 0.5 : 0.93 });
    celula.contorno
      .clear()
      .circle(0, 0, nuevoRadio)
      .stroke({ color: 0xffe6eb, width: 2, alpha: 0.9 });
    celula.nombre.y = nuevoRadio + 8;
    if (celula.mascara && celula.retrato) {
      celula.mascara
        .clear()
        .circle(0, 0, Math.max(3, nuevoRadio - 2))
        .fill(0xffffff);
      celula.retrato.width = Math.max(6, (nuevoRadio - 2) * 2);
      celula.retrato.height = Math.max(6, (nuevoRadio - 2) * 2);
    }
  }

  private actualizarCamara(dt: number): void {
    let objetivo = this.buscarJugador(this.usuarioCamara ?? "");
    if (!objetivo || this.tiempoJuego >= this.camaraHasta) {
      this.usuarioCamara = undefined;
      objetivo = undefined;
      for (const celula of this.estado.jugadores) {
        if (celula.vida > 0 && (!objetivo || celula.masa > objetivo.masa)) {
          objetivo = celula;
        }
      }
    }

    const destinoX = objetivo?.x ?? CENTRO_MAPA_X;
    const destinoY = objetivo?.y ?? CENTRO_MAPA_Y;
    const masa = objetivo?.masa ?? MASA_INICIAL;
    const zoomObjetivo = limitar(
      1 / Math.pow(Math.max(1, masa / MASA_INICIAL), 0.14),
      0.38,
      1,
    );
    const suavizado = Math.min(1, Math.max(0, dt) * 3.2);
    this.camaraX += (destinoX - this.camaraX) * suavizado;
    this.camaraY += (destinoY - this.camaraY) * suavizado;
    this.zoom += (zoomObjetivo - this.zoom) * suavizado;
    this.capaMundo.scale.set(this.zoom);
    this.capaMundo.position.set(
      CENTRO_VISTA_X - this.camaraX * this.zoom,
      CENTRO_VISTA_Y - this.camaraY * this.zoom,
    );
  }

  private actualizarCoronaLider(): void {
    let lider: JugadorCirculo | undefined;
    for (const celula of this.estado.jugadores) {
      if (celula.vida > 0 && (!lider || celula.masa > lider.masa)) {
        lider = celula;
      }
    }
    if (!lider) {
      this.coronaLider.visible = false;
      return;
    }
    this.coronaLider.visible = true;
    this.coronaLider.position.set(lider.x, lider.y - lider.radio - 14);
  }

  private actualizarRadar(): void {
    if (this.tiempoJuego < this.proximaActualizacionRadar) {
      return;
    }
    this.proximaActualizacionRadar = this.tiempoJuego + 0.15;

    const escala = RADAR_TAMANO / MAPA_ANCHO;
    const g = this.radarPuntos;
    g.clear();

    for (let i = 0; i < this.virus.length; i += 1) {
      const v = this.virus[i];
      g.circle(v.x * escala, v.y * escala, 1.8).fill({
        color: 0x63ee96,
        alpha: 0.7,
      });
    }

    for (let i = 0; i < this.estado.jugadores.length; i += 1) {
      const c = this.estado.jugadores[i];
      if (c.vida <= 0) {
        continue;
      }
      const esLider = c.usuario === this.usuarioLider;
      const radioPunto = esLider
        ? 3.4
        : Math.max(1.8, Math.min(3, c.radio * escala * 1.4));
      g.circle(c.x * escala, c.y * escala, radioPunto).fill({
        color: esLider ? 0xffd26f : c.color,
        alpha: 0.95,
      });
    }

    const vistaAncho = (ANCHO / this.zoom) * escala;
    const vistaAlto = (550 / this.zoom) * escala;
    const vistaX = limitar(
      this.camaraX * escala - vistaAncho * 0.5,
      0,
      RADAR_TAMANO - vistaAncho,
    );
    const vistaY = limitar(
      this.camaraY * escala - vistaAlto * 0.5,
      0,
      RADAR_TAMANO - vistaAlto,
    );
    g.rect(vistaX, vistaY, vistaAncho, vistaAlto).stroke({
      color: 0xfff1f4,
      width: 1,
      alpha: 0.55,
    });
  }

  private actualizarInterfaz(): void {
    if (this.tiempoJuego < this.proximaActualizacionHUD) {
      return;
    }
    this.proximaActualizacionHUD = this.tiempoJuego + 0.25;
    const segundo = Math.ceil(this.tiempoRonda);
    if (segundo !== this.ultimoSegundo) {
      this.ultimoSegundo = segundo;
      const minutos = Math.floor(segundo / 60);
      const resto = String(segundo % 60).padStart(2, "0");
      const vivas = this.estado.jugadores.reduce(
        (total, celula) => total + Number(celula.vida > 0),
        0,
      );
      this.contador.text = `${vivas} células · ${minutos}:${resto}`;
      this.actualizarMarcador();
      if (!this.estado.terminada && this.usuarioCamara) {
        this.mostrarEstado(`Cámara en ${this.usuarioCamara}`);
      } else if (!this.estado.terminada && this.usuarioLider) {
        this.mostrarEstado(`Líder: ${this.usuarioLider}`);
      }
    }
  }

  private actualizarMarcador(): void {
    const top = calcularClasificacion(this.estado.jugadores);
    this.usuarioLider = top[0]?.usuario;
    for (let i = 0; i < this.filasMarcador.length; i += 1) {
      const resultado = top[i];
      const fila = this.filasMarcador[i];
      const masa = this.masasMarcador[i];
      const textoNombre = resultado
        ? `${i + 1}. ${resultado.usuario.slice(0, 10)}`
        : "";
      const textoMasa = resultado ? String(Math.floor(resultado.masa)) : "";
      if (fila.text !== textoNombre) {
        fila.text = textoNombre;
      }
      if (masa.text !== textoMasa) {
        masa.text = textoMasa;
      }
      if (resultado) {
        const tinte =
          i === 0
            ? 0xffd26f
            : resultado.usuario === this.usuarioReciente
              ? 0xff9bad
              : 0xdce8eb;
        fila.tint = tinte;
        masa.tint = tinte;
      }
    }
  }

  private agregarComentario(
    usuario: string,
    texto: string,
    color = 0xf5dce1,
  ): void {
    const limpio = texto
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160);
    if (!limpio) {
      return;
    }

    const textoCompleto = `${usuario.slice(0, 18)}: ${limpio}`;
    const textoVisible =
      textoCompleto.length > 58
        ? `${textoCompleto.slice(0, 57)}…`
        : textoCompleto;
    this.mensajes.unshift({
      texto: textoVisible,
      color,
    });
    this.mensajes.length = Math.min(this.mensajes.length, MAX_LINEAS_CHAT);
    for (let i = 0; i < this.lineasChat.length; i += 1) {
      const entrada = this.mensajes[i];
      this.lineasChat[i].text = entrada?.texto ?? "";
      this.lineasChat[i].tint = entrada?.color ?? 0xf5dce1;
    }
  }

  private crearOnda(
    x: number,
    y: number,
    color: number,
    duracion = 0.65,
    escalaFinal = 5,
  ): void {
    const onda = new Graphics()
      .circle(0, 0, 22)
      .stroke({ color, width: 4, alpha: 0.9 });
    onda.position.set(x, y);
    this.capaEfectos.addChild(onda);
    gsap.to(onda.scale, {
      x: escalaFinal,
      y: escalaFinal,
      duration: duracion,
      ease: "power2.out",
    });
    gsap.to(onda, {
      alpha: 0,
      duration: duracion,
      ease: "power2.out",
      onComplete: () => {
        gsap.killTweensOf(onda.scale);
        onda.destroy();
      },
    });
  }

  private terminarRonda(): void {
    const ranking = calcularClasificacion(this.estado.jugadores, MAX_JUGADORES);
    this.estado.ganador = ranking[0]?.usuario ?? null;
    this.estado.terminada = true;
    this.estado.tiempoFinal = DURACION_FIN_RONDA;
    this.coronaLider.visible = false;
    this.mostrarEstado("Fin de la ronda");
  }

  private mostrarEstado(texto: string): void {
    this.estadoTexto.text = texto;
  }

  private actualizarDescanso(dt: number): void {
    if (this.estado.tiempoFinal <= dt) {
      for (const celula of this.estado.jugadores) {
        this.destruirVistaCelula(celula);
      }
    }
    const termino = actualizarFinRonda(this.estado, dt);
    if (termino) {
      gsap.killTweensOf(this.bannerGanador.scale);
      this.bannerGanador.visible = false;
      this.bannerGanador.scale.set(1);
      this.bannerGanador.alpha = 1;
      this.segundoCuenta = -1;
      this.tiempoRonda = DURACION_RONDA;
      this.ultimoSegundo = -1;
      for (const participante of this.participantes.values()) {
        participante.bajas = 0;
        participante.reapareceEn = 0;
        const celula = this.crearCelula(
          participante,
          MASA_INICIAL,
          this.posicionInicial(),
          0,
        );
        if (agregarCombatiente(this.estado, celula)) {
          this.capaArena.addChild(celula.vista);
        } else {
          this.destruirVistaCelula(celula);
        }
      }
      this.mostrarEstado("Nueva ronda · roster persistente");
      this.actualizarInterfaz();
      return;
    }
    this.mostrarGanador();
    this.actualizarInterfaz();
  }

  private mostrarGanador(): void {
    if (!this.bannerGanador.visible) {
      this.bannerGanador.visible = true;
      this.bannerGanador.scale.set(0.75);
      gsap.to(this.bannerGanador.scale, {
        x: 1,
        y: 1,
        duration: 0.45,
        ease: "back.out(1.7)",
      });
    }
    const ganador = this.estado.ganador;
    const titulo = ganador ? `¡GANÓ ${ganador.slice(0, 18)}!` : "¡NUEVA RONDA!";
    if (this.tituloGanador.text !== titulo) {
      this.tituloGanador.text = titulo;
    }
    const segundos = Math.ceil(this.estado.tiempoFinal);
    if (this.segundoCuenta !== segundos) {
      this.segundoCuenta = segundos;
      this.cuentaRegresiva.text = `Nueva ronda en ${segundos} s`;
    }
  }
}

export function crearJuegoCirculos(): JuegoCirculos {
  return new JuegoCirculos();
}
