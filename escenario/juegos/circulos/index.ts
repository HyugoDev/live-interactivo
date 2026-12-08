import { gsap } from "gsap";
import { Container, Graphics, Sprite, Text } from "pixi.js";
import { AudioArena, type TipoSonidoRegalo } from "../../audio.ts";
import type { EventoLive } from "../../eventos.ts";
import { crearTexto } from "../../hud.ts";
import { ANCHO, Motor } from "../../motor.ts";
import type { Juego, OpcionesJuego } from "../tipos.ts";
import { CacheAvatares } from "./avatares.ts";
import { ColaEspera } from "./cola.ts";
import { HudCirculos } from "./hud.ts";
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
const REGALOS: Record<string, TipoSonidoRegalo> = {
  rose: "rosa",
  rosa: "rosa",
  heart: "rosa",
  corazon: "rosa",
  corazón: "rosa",
  tiktok: "rosa",
  perfume: "rosa",
  galaxy: "galaxia",
  galaxia: "galaxia",
  universe: "galaxia",
  universo: "galaxia",
  planet: "galaxia",
  planeta: "galaxia",
  doughnut: "escudo",
  dona: "escudo",
  coffee: "escudo",
  cafe: "escudo",
  café: "escudo",
  "ice cream cone": "escudo",
  helado: "escudo",
  "finger heart": "escudo",
  crown: "corona",
  corona: "corona",
  lion: "corona",
  leon: "corona",
  león: "corona",
  swan: "corona",
  cisne: "corona",
  rocket: "corona",
  cohete: "corona",
  gg: "corona",
};

interface Participante {
  usuario: string;
  avatar?: string;
  color: number;
  bajas: number;
  reapareceEn: number;
}

interface JugadorCirculo extends Combatiente, CelulaIA {
  avatar?: string;
  avatarCargado?: string;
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

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.max(minimo, Math.min(maximo, valor));
}

function limitarEntero(
  valor: number | undefined,
  minimo: number,
  maximo: number,
  porDefecto: number,
): number {
  if (typeof valor !== "number" || !Number.isFinite(valor)) {
    return porDefecto;
  }
  return Math.max(minimo, Math.min(maximo, Math.round(valor)));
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
  readonly titulo = "Agar FFA autónomo";
  private readonly estado: EstadoRonda<JugadorCirculo> = crearEstadoRonda();
  private readonly participantes = new Map<string, Participante>();
  private readonly cola = new ColaEspera();
  private readonly victorias = new Map<string, number>();
  private readonly avatares = new CacheAvatares();
  private readonly esAvatarActivo = (url: string): boolean =>
    this.usaAvatar(url);
  private readonly capaMundo = new Container();
  private readonly capaComida = new Container();
  private readonly capaArena = new Container();
  private readonly capaVirus = new Container();
  private readonly capaEfectos = new Container();
  private readonly coronaLider = new Graphics();
  private readonly grillaComida = new GrillaComida(
    MAPA_ANCHO,
    MAPA_ALTO,
    CANTIDAD_COMIDA,
  );
  private readonly comida: ComidaArena[] = [];
  private readonly virus: VirusArena[] = [];
  private readonly duracionRonda: number;
  private readonly maxParticipantes: number;
  private readonly hud: HudCirculos;
  private readonly audio: AudioArena;
  private ultimoRanking: string[] = [];
  private tiempoRonda: number;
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
  private proximaLimpiezaAvatares = 10;
  private destruido = false;

  constructor(opciones: OpcionesJuego = {}) {
    this.duracionRonda = limitarEntero(
      opciones.duracionRonda,
      5,
      3600,
      DURACION_RONDA,
    );
    this.maxParticipantes = limitarEntero(
      opciones.maxParticipantes,
      1,
      100,
      MAX_JUGADORES,
    );
    this.tiempoRonda = this.duracionRonda;
    this.hud = new HudCirculos(MAPA_ANCHO, this.duracionRonda, CENTRO_VISTA_Y);
    this.audio = new AudioArena(opciones.audio ?? true);
  }

  get cantidadParticipantes(): number {
    return this.participantes.size;
  }

  get enCola(): number {
    return this.cola.longitud;
  }

  get tiempoRestante(): number {
    return this.tiempoRonda;
  }

  get rondaTerminada(): boolean {
    return this.estado.terminada;
  }

  get ganadorActual(): string | null {
    return this.estado.ganador;
  }

  obtenerVictorias(usuario: string): number {
    return this.victorias.get(usuario) ?? 0;
  }

  buscarMasaTotal(usuario: string): number {
    let total = 0;
    for (const celula of this.estado.jugadores) {
      if (celula.vida > 0 && celula.usuario === usuario) {
        total += celula.masa;
      }
    }
    return total;
  }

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
    if (this.destruido) {
      return;
    }

    const delta = limitar(dt, 0, 0.05);
    this.tiempoJuego += delta;

    if (this.tiempoJuego >= this.proximaLimpiezaAvatares) {
      this.proximaLimpiezaAvatares = this.tiempoJuego + 10;
      this.avatares.limpiarInactivos(this.tiempoJuego, this.esAvatarActivo);
    }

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

  destruir(): void {
    if (this.destruido) {
      return;
    }
    this.destruido = true;

    this.hud.destruir();
    for (const virus of this.virus) {
      gsap.killTweensOf(virus.vista.scale);
    }
    for (const efecto of this.capaEfectos.children) {
      gsap.killTweensOf(efecto);
      gsap.killTweensOf(efecto.scale);
    }
    for (const celula of this.estado.jugadores) {
      this.destruirVistaCelula(celula);
    }
    this.estado.jugadores.length = 0;
    this.participantes.clear();
    this.cola.limpiar();
    this.victorias.clear();
    this.ultimoRanking = [];
    this.comida.length = 0;
    this.virus.length = 0;
    this.avatares.destruir();
    this.audio.destruir();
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

    this.hud.montar(escenario);
    for (let i = 0; i < CANTIDAD_COMIDA; i += 1) {
      this.crearComida(i);
    }
    for (let i = 0; i < CANTIDAD_VIRUS; i += 1) {
      this.crearVirus();
    }
    this.actualizarCamara(1);
    this.actualizarRadar();
  }

  private agregarParticipante(usuario: string, avatar?: string): void {
    const existente = this.participantes.get(usuario);
    if (existente) {
      if (avatar && existente.avatar !== avatar) {
        const avatarAnterior = existente.avatar;
        existente.avatar = avatar;
        for (const celula of this.estado.jugadores) {
          if (celula.usuario === usuario && celula.vida > 0) {
            celula.avatar = avatar;
            void this.cargarAvatar(avatar, celula);
          }
        }
        if (avatarAnterior) {
          this.avatares.limpiarInactivos(this.tiempoJuego, this.esAvatarActivo);
        }
      }
      return;
    }

    if (this.participantes.size >= this.maxParticipantes) {
      const yaEstaba = this.cola.tiene(usuario);
      const posicion = this.cola.encolar(usuario, avatar);
      if (!yaEstaba && posicion > 0) {
        this.agregarComentario(
          "Arena",
          `${usuario} en cola de espera (#${posicion})`,
          0x8ac7ff,
        );
      }
      return;
    }

    this.incorporarParticipante(usuario, avatar);
  }

  retirarParticipante(usuario: string): boolean {
    if (!this.participantes.delete(usuario)) {
      return false;
    }
    for (let i = this.estado.jugadores.length - 1; i >= 0; i -= 1) {
      const celula = this.estado.jugadores[i];
      if (celula.usuario === usuario) {
        this.destruirVistaCelula(celula);
        this.estado.jugadores.splice(i, 1);
      }
    }
    this.estado.usuarios.delete(usuario);
    this.estado.participantes = this.estado.usuarios.size;
    this.avatares.limpiarInactivos(this.tiempoJuego, this.esAvatarActivo);
    this.incorporarDesdeCola();
    return true;
  }

  private incorporarParticipante(usuario: string, avatar?: string): boolean {
    if (
      this.participantes.has(usuario) ||
      this.participantes.size >= this.maxParticipantes
    ) {
      return false;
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
      return true;
    }

    const celula = this.crearCelula(
      participante,
      MASA_INICIAL,
      this.posicionInicial(),
      0,
    );
    if (!agregarCombatiente(this.estado, celula, this.maxParticipantes)) {
      this.destruirVistaCelula(celula);
      this.participantes.delete(usuario);
      return false;
    }
    this.capaArena.addChild(celula.vista);
    this.mostrarEstado("Ronda en curso");
    this.actualizarInterfaz();
    return true;
  }

  private incorporarDesdeCola(): number {
    const disponibles = this.maxParticipantes - this.participantes.size;
    if (disponibles <= 0 || this.cola.longitud === 0) {
      return 0;
    }
    const siguientes = this.cola.tomarSiguientes(disponibles);
    let incorporados = 0;
    for (const espera of siguientes) {
      if (this.incorporarParticipante(espera.usuario, espera.avatar)) {
        incorporados += 1;
      }
    }
    return incorporados;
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
      const textura = await this.avatares.cargar(
        url,
        this.tiempoJuego,
        () =>
          !this.destruido &&
          Boolean(celula.vista.parent) &&
          celula.vida > 0 &&
          celula.avatar === url,
        this.esAvatarActivo,
      );
      if (!textura) {
        return;
      }

      if (celula.retrato) {
        celula.retrato.mask = null;
        celula.retrato.destroy();
      }
      if (celula.mascara) {
        celula.mascara.destroy();
      }
      if (celula.avatarCargado) {
        this.avatares.liberar(
          celula.avatarCargado,
          this.tiempoJuego,
          this.esAvatarActivo,
        );
      }

      const mascara = new Graphics();
      const retrato = new Sprite(textura);
      retrato.anchor.set(0.5);
      retrato.mask = mascara;
      celula.mascara = mascara;
      celula.retrato = retrato;
      celula.avatarCargado = url;
      celula.vista.addChildAt(mascara, 1);
      celula.vista.addChildAt(retrato, 2);
      this.actualizarAspecto(celula, true);
    } catch (error) {
      console.warn(`No se pudo cargar el avatar de ${celula.usuario}.`, error);
    }
  }

  private usaAvatar(url: string): boolean {
    for (const participante of this.participantes.values()) {
      if (participante.avatar === url) {
        return true;
      }
    }
    for (const espera of this.cola.listar()) {
      if (espera.avatar === url) {
        return true;
      }
    }
    return false;
  }

  private destruirVistaCelula(celula: JugadorCirculo): void {
    gsap.killTweensOf(celula.vista);
    gsap.killTweensOf(celula.vista.scale);
    if (celula.retrato) {
      celula.retrato.mask = null;
    }
    celula.vista.destroy({ children: true });
    if (celula.avatarCargado) {
      this.avatares.liberar(
        celula.avatarCargado,
        this.tiempoJuego,
        this.esAvatarActivo,
      );
      celula.avatarCargado = undefined;
    }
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
    this.audio.reproducirVirus();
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
    this.audio.reproducirAbsorcion();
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
    const tipo = REGALOS[regalo.trim().toLowerCase()];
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
    const esCombo = cantidad > 1;
    const etiquetaCombo = esCombo ? ` · COMBO ×${cantidad}` : "";
    this.audio.reproducirRegalo(tipo, esCombo);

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
      if (esCombo) {
        this.crearOnda(celula.x, celula.y, 0xff4b69, 0.75, 6.2);
        this.hud.mostrarCombo(`COMBO ×${cantidad} · ${usuario}`, 0xff9bad);
      }
      this.agregarComentario(
        "Arena",
        `${usuario} recibió impulso (${regalo}${etiquetaCombo})`,
        0xffd26f,
      );
      return;
    }

    if (tipo === "escudo") {
      const bonoMasa = 12 + (fuerza - 1) * 6;
      celula.inmuneVirusHasta = Math.max(
        celula.inmuneVirusHasta,
        this.tiempoJuego + 6 + Math.min(cantidad - 1, 4),
      );
      celula.masa = calcularMasaAbsorbida(celula.masa, bonoMasa);
      this.actualizarAspecto(celula, true);
      this.crearOnda(celula.x, celula.y, 0x63ee96, 0.7, 5.2);
      if (esCombo) {
        this.crearOnda(celula.x, celula.y, 0x8ac7ff, 0.8, 6.4);
        this.hud.mostrarCombo(`ESCUDO ×${cantidad} · ${usuario}`, 0x63ee96);
      }
      this.agregarComentario(
        "Arena",
        `${usuario} activó escudo antivirus +${bonoMasa} masa${etiquetaCombo}`,
        0x91e2c1,
      );
      return;
    }

    if (tipo === "corona") {
      const bonoMasa = 25 + (fuerza - 1) * 10;
      celula.masa = calcularMasaAbsorbida(celula.masa, bonoMasa);
      celula.impulsoHasta =
        this.tiempoJuego + 2.5 + Math.min(cantidad - 1, 4) * 0.3;
      this.actualizarAspecto(celula, true);
      for (const rival of this.estado.jugadores) {
        if (rival.vida <= 0 || rival.usuario === usuario) {
          continue;
        }
        const dx = rival.x - celula.x;
        const dy = rival.y - celula.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 0 && dist < 320) {
          const empuje = (1 - dist / 320) * (240 + fuerza * 20);
          rival.vx += (dx / dist) * empuje;
          rival.vy += (dy / dist) * empuje;
        }
      }
      this.crearOnda(celula.x, celula.y, 0xffc857, 0.75, 6.4);
      this.crearOnda(celula.x, celula.y, 0xff4b69, 0.55, 4.4);
      if (esCombo) {
        this.hud.mostrarCombo(`FURIA ×${cantidad} · ${usuario}`, 0xffc857);
      }
      this.agregarComentario(
        "Arena",
        `${usuario} desató furia real +${bonoMasa} masa${etiquetaCombo}`,
        0xffc857,
      );
      return;
    }

    const totalPellets = Math.min(
      120,
      CANTIDAD_PELLETS_GALAXIA + Math.min(cantidad - 1, 6) * 10,
    );
    for (let i = 0; i < totalPellets; i += 1) {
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
    if (esCombo) {
      this.crearOnda(celula.x, celula.y, 0xf45c8b, 0.85, 7.2);
      this.hud.mostrarCombo(`GALAXIA ×${cantidad} · ${usuario}`, 0x8ac7ff);
    }
    this.agregarComentario(
      "Arena",
      `${usuario} dispersó ${totalPellets} pellets (${regalo}${etiquetaCombo})`,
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
    this.hud.actualizarRadar(
      this.virus,
      this.estado.jugadores,
      this.usuarioLider,
      this.camaraX,
      this.camaraY,
      this.zoom,
    );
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
      const colaSufijo =
        this.cola.longitud > 0 ? ` (+${this.cola.longitud})` : "";
      this.hud.actualizarContador(
        `${vivas} células${colaSufijo} · ${minutos}:${resto}`,
      );
      const top = calcularClasificacion(this.estado.jugadores);
      this.usuarioLider = top[0]?.usuario;
      this.hud.actualizarMarcador(top, this.usuarioReciente, this.victorias);
      if (!this.estado.terminada && this.usuarioCamara) {
        this.mostrarEstado(`Cámara en ${this.usuarioCamara}`);
      } else if (!this.estado.terminada && this.usuarioLider) {
        this.mostrarEstado(`Líder: ${this.usuarioLider}`);
      }
    }
  }

  private agregarComentario(
    usuario: string,
    texto: string,
    color = 0xf5dce1,
  ): void {
    this.hud.agregarComentario(usuario, texto, color);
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
    const ranking = calcularClasificacion(
      this.estado.jugadores,
      this.maxParticipantes,
    );
    this.ultimoRanking = ranking.map((entrada) => entrada.usuario);
    const ganador = ranking[0]?.usuario ?? null;
    this.estado.ganador = ganador;
    if (ganador) {
      this.victorias.set(ganador, (this.victorias.get(ganador) ?? 0) + 1);
    }
    this.estado.terminada = true;
    this.estado.tiempoFinal = DURACION_FIN_RONDA;
    this.coronaLider.visible = false;
    this.audio.reproducirVictoria();
    this.mostrarEstado("Fin de la ronda");
  }

  private mostrarEstado(texto: string): void {
    this.hud.mostrarEstado(texto);
  }

  private rotarColaEntreRondas(): void {
    this.incorporarDesdeCola();
    if (this.cola.longitud === 0 || this.participantes.size === 0) {
      return;
    }

    const cupos =
      this.maxParticipantes === 1
        ? 1
        : Math.min(
            this.cola.longitud,
            Math.max(1, Math.floor(this.maxParticipantes / 4)),
          );
    const candidatosSalida = this.seleccionarParaRotar(cupos);
    if (candidatosSalida.length === 0) {
      return;
    }

    const entrantes = this.cola.tomarSiguientes(candidatosSalida.length);
    for (const saliente of candidatosSalida) {
      this.participantes.delete(saliente.usuario);
      this.cola.encolar(saliente.usuario, saliente.avatar);
    }
    for (const entrante of entrantes) {
      this.participantes.set(entrante.usuario, {
        usuario: entrante.usuario,
        avatar: entrante.avatar,
        color: COLORES[this.participantes.size % COLORES.length],
        bajas: 0,
        reapareceEn: 0,
      });
    }
    this.avatares.limpiarInactivos(this.tiempoJuego, this.esAvatarActivo);
    this.agregarComentario(
      "Arena",
      `Cola rotada: entraron ${entrantes.map((e) => e.usuario).join(", ")}`,
      0x8ac7ff,
    );
  }

  private seleccionarParaRotar(cantidad: number): Participante[] {
    const ordenRanking = new Map<string, number>();
    for (let i = 0; i < this.ultimoRanking.length; i += 1) {
      ordenRanking.set(this.ultimoRanking[i], i);
    }
    const lista = Array.from(this.participantes.values());
    lista.sort((a, b) => {
      const posA = ordenRanking.get(a.usuario) ?? Number.MAX_SAFE_INTEGER;
      const posB = ordenRanking.get(b.usuario) ?? Number.MAX_SAFE_INTEGER;
      return posB - posA;
    });
    return lista.slice(0, Math.min(cantidad, lista.length));
  }

  private actualizarDescanso(dt: number): void {
    if (this.estado.tiempoFinal <= dt) {
      for (const celula of this.estado.jugadores) {
        this.destruirVistaCelula(celula);
      }
    }
    const termino = actualizarFinRonda(this.estado, dt);
    if (termino) {
      this.hud.ocultarGanador();
      this.tiempoRonda = this.duracionRonda;
      this.ultimoSegundo = -1;
      this.rotarColaEntreRondas();
      for (const participante of this.participantes.values()) {
        participante.bajas = 0;
        participante.reapareceEn = 0;
        const celula = this.crearCelula(
          participante,
          MASA_INICIAL,
          this.posicionInicial(),
          0,
        );
        if (agregarCombatiente(this.estado, celula, this.maxParticipantes)) {
          this.capaArena.addChild(celula.vista);
        } else {
          this.destruirVistaCelula(celula);
        }
      }
      this.mostrarEstado("Nueva ronda · roster persistente");
      this.actualizarInterfaz();
      return;
    }
    const victoriasGanador = this.estado.ganador
      ? this.obtenerVictorias(this.estado.ganador)
      : 0;
    this.hud.mostrarGanador(
      this.estado.ganador,
      this.estado.tiempoFinal,
      victoriasGanador,
    );
    this.actualizarInterfaz();
  }
}

export function crearJuegoCirculos(opciones?: OpcionesJuego): JuegoCirculos {
  return new JuegoCirculos(opciones);
}
