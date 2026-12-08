import { gsap } from "gsap";
import { Container, Graphics, Text } from "pixi.js";
import { ANCHO } from "./motor.ts";

const MAX_LINEAS_CHAT = 6;
const FILAS_MARCADOR = 10;

export interface ItemGuiaHud {
  color: number;
  titulo: string;
  detalle: string;
}

export interface EntradaMarcador {
  usuario: string;
  valor: number;
  victorias?: number;
}

export interface OpcionesHudLive {
  etiquetaMetrica?: string;
  tituloGuia?: string;
  notaGuia?: string;
  tituloChat?: string;
  centroBannerY?: number;
  guia: readonly ItemGuiaHud[];
}

export function crearTexto(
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

export function sanearComentario(
  usuario: string,
  texto: string,
): string | undefined {
  // eslint-disable-next-line no-control-regex -- Sanea caracteres de control de comentarios del chat
  const sinControl = texto.replace(/[\u0000-\u001f\u007f]/g, " ");
  const limpio = sinControl.replace(/\s+/g, " ").trim().slice(0, 160);
  if (!limpio) {
    return undefined;
  }

  const textoCompleto = `${usuario.slice(0, 18)}: ${limpio}`;
  return textoCompleto.length > 58
    ? `${textoCompleto.slice(0, 57)}…`
    : textoCompleto;
}

export function formatearNotaRonda(duracionSegundos: number): string {
  if (duracionSegundos >= 60 && duracionSegundos % 60 === 0) {
    return `Rondas de ${duracionSegundos / 60} min`;
  }
  return `Rondas de ${duracionSegundos} s`;
}

export class HudLive {
  private readonly mensajes: { texto: string; color: number }[] = [];
  private readonly lineasChat: Text[] = [];
  private readonly filasMarcador: Text[] = [];
  private readonly valoresMarcador: Text[] = [];
  private readonly contador = crearTexto(
    "Esperando al chat",
    12.5,
    "#ff9bad",
    true,
  );
  private readonly estadoTexto = crearTexto("", 10.5, "#b9c6cc");
  private readonly tituloMarcador = crearTexto("Top 10", 10.5, "#b9c6cc", true);
  private readonly etiquetaMetrica: Text;
  private readonly textoVictorias = crearTexto(
    "Victorias: —",
    9.5,
    "#ffd26f",
    true,
  );
  private readonly bannerCombo = new Container();
  private readonly fondoCombo = new Graphics();
  private readonly textoCombo = crearTexto("", 12, "#fff1f4", true);
  private readonly bannerGanador = new Container();
  private readonly tituloGanador = crearTexto("", 30, "#ffd26f", true);
  private readonly cuentaRegresiva = crearTexto("", 15, "#fff1f4");
  private segundoCuenta = -1;
  private ultimoGanadorBanner?: string | null;
  private ultimasVictoriasBanner = 0;

  constructor(private readonly opciones: OpcionesHudLive) {
    this.etiquetaMetrica = crearTexto(
      opciones.etiquetaMetrica ?? "Puntos",
      10.5,
      "#8ca0a8",
      true,
    );
  }

  montar(escenario: Container): void {
    const centroX = ANCHO / 2;
    const pildoraEstado = new Graphics()
      .roundRect(174, 14, 192, 48, 12)
      .fill({ color: 0x0b1014, alpha: 0.82 })
      .stroke({ color: 0x52636b, width: 1, alpha: 0.5 });

    this.contador.anchor.set(0.5);
    this.contador.position.set(centroX, 27);
    this.estadoTexto.anchor.set(0.5);
    this.estadoTexto.position.set(centroX, 46);
    escenario.addChild(pildoraEstado, this.contador, this.estadoTexto);

    this.construirMarcador(escenario);
    this.construirPanelInferior(escenario);
    this.construirCombo(escenario);
    this.construirBanner(escenario);
  }

  actualizarContador(texto: string): void {
    if (this.contador.text !== texto) {
      this.contador.text = texto;
    }
  }

  mostrarEstado(texto: string): void {
    if (this.estadoTexto.text !== texto) {
      this.estadoTexto.text = texto;
    }
  }

  actualizarMarcador(
    top: readonly EntradaMarcador[],
    usuarioResaltado?: string,
  ): void {
    for (let i = 0; i < this.filasMarcador.length; i += 1) {
      const resultado = top[i];
      const fila = this.filasMarcador[i];
      const valor = this.valoresMarcador[i];
      const marcaVictorias =
        resultado?.victorias && resultado.victorias > 0
          ? ` ★${resultado.victorias}`
          : "";
      const nombreRecortado = resultado
        ? resultado.usuario.slice(0, marcaVictorias ? 8 : 10)
        : "";
      const textoNombre = resultado
        ? `${i + 1}. ${nombreRecortado}${marcaVictorias}`
        : "";
      const textoValor = resultado ? String(Math.floor(resultado.valor)) : "";
      if (fila.text !== textoNombre) {
        fila.text = textoNombre;
      }
      if (valor.text !== textoValor) {
        valor.text = textoValor;
      }
      if (resultado) {
        const tinte =
          i === 0
            ? 0xffd26f
            : resultado.usuario === usuarioResaltado
              ? 0xff9bad
              : 0xdce8eb;
        fila.tint = tinte;
        valor.tint = tinte;
      }
    }
  }

  actualizarVictorias(victorias: ReadonlyMap<string, number>): void {
    let lider: string | undefined;
    let maxVictorias = 0;
    let total = 0;
    for (const [usuario, cantidad] of victorias) {
      total += cantidad;
      if (cantidad > maxVictorias) {
        maxVictorias = cantidad;
        lider = usuario;
      }
    }
    const texto = lider
      ? `Victorias (${total}): ${lider.slice(0, 9)} ${maxVictorias}`
      : "Victorias: 0";
    if (this.textoVictorias.text !== texto) {
      this.textoVictorias.text = texto;
    }
  }

  mostrarCombo(texto: string, color = 0xffd26f): void {
    gsap.killTweensOf(this.bannerCombo);
    gsap.killTweensOf(this.bannerCombo.scale);

    this.fondoCombo
      .clear()
      .roundRect(-130, -15, 260, 30, 14)
      .fill({ color: 0x10191d, alpha: 0.94 })
      .stroke({ color, width: 2 });
    this.textoCombo.text = texto;
    this.textoCombo.tint = color;
    this.bannerCombo.visible = true;
    this.bannerCombo.alpha = 1;
    this.bannerCombo.scale.set(0.75);

    gsap.to(this.bannerCombo.scale, {
      x: 1,
      y: 1,
      duration: 0.25,
      ease: "back.out(1.7)",
    });
    gsap.to(this.bannerCombo, {
      alpha: 0,
      delay: 1.5,
      duration: 0.45,
      ease: "power2.out",
      onComplete: () => {
        this.bannerCombo.visible = false;
      },
    });
  }

  agregarMensaje(usuario: string, texto: string, color = 0xf5dce1): void {
    const textoVisible = sanearComentario(usuario, texto);
    if (!textoVisible) {
      return;
    }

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

  mostrarGanador(
    ganador: string | null,
    segundosRestantes: number,
    victoriasGanador = 0,
  ): void {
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

    const titulo = ganador ? `¡GANÓ ${ganador.slice(0, 18)}!` : "¡NUEVA RONDA!";
    if (this.tituloGanador.text !== titulo) {
      this.tituloGanador.text = titulo;
    }

    const segundos = Math.ceil(segundosRestantes);
    if (
      this.segundoCuenta !== segundos ||
      this.ultimoGanadorBanner !== ganador ||
      this.ultimasVictoriasBanner !== victoriasGanador
    ) {
      this.segundoCuenta = segundos;
      this.ultimoGanadorBanner = ganador;
      this.ultimasVictoriasBanner = victoriasGanador;
      const prefijoVictorias =
        ganador && victoriasGanador > 0
          ? `${victoriasGanador} ${victoriasGanador === 1 ? "victoria" : "victorias"} · `
          : "";
      this.cuentaRegresiva.text = `${prefijoVictorias}Nueva ronda en ${segundos} s`;
    }
  }

  ocultarGanador(): void {
    gsap.killTweensOf(this.bannerGanador.scale);
    this.bannerGanador.visible = false;
    this.bannerGanador.scale.set(1);
    this.bannerGanador.alpha = 1;
    this.segundoCuenta = -1;
    this.ultimoGanadorBanner = undefined;
    this.ultimasVictoriasBanner = 0;
  }

  destruir(): void {
    gsap.killTweensOf(this.bannerGanador);
    gsap.killTweensOf(this.bannerGanador.scale);
    gsap.killTweensOf(this.bannerCombo);
    gsap.killTweensOf(this.bannerCombo.scale);
  }

  private construirMarcador(escenario: Container): void {
    const fondo = new Graphics()
      .roundRect(376, 14, 148, 200, 10)
      .fill({ color: 0x0b1014, alpha: 0.84 })
      .stroke({ color: 0x52636b, width: 1, alpha: 0.5 })
      .rect(386, 37, 128, 1)
      .fill({ color: 0x52636b, alpha: 0.35 })
      .rect(386, 189, 128, 1)
      .fill({ color: 0x52636b, alpha: 0.35 });
    this.tituloMarcador.position.set(386, 20);
    this.etiquetaMetrica.anchor.set(1, 0);
    this.etiquetaMetrica.position.set(514, 20);
    this.textoVictorias.position.set(386, 194);
    escenario.addChild(
      fondo,
      this.tituloMarcador,
      this.etiquetaMetrica,
      this.textoVictorias,
    );

    for (let i = 0; i < FILAS_MARCADOR; i += 1) {
      const y = 42 + i * 14.5;
      const fila = crearTexto("", 10.5, "#ffffff");
      fila.tint = 0xdce8eb;
      fila.position.set(386, y);
      const valor = crearTexto("", 10.5, "#ffffff", true);
      valor.tint = 0xdce8eb;
      valor.anchor.set(1, 0);
      valor.position.set(514, y);
      this.filasMarcador.push(fila);
      this.valoresMarcador.push(valor);
      escenario.addChild(fila, valor);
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

    const tituloGuia = crearTexto(
      this.opciones.tituloGuia ?? "Cómo jugar",
      11.5,
      "#ff9bad",
      true,
    );
    tituloGuia.position.set(24, 643);
    const notaGuia = crearTexto(this.opciones.notaGuia ?? "", 10, "#9ab0b8");
    notaGuia.anchor.set(1, 0);
    notaGuia.position.set(516, 645);
    escenario.addChild(panel, tituloGuia, notaGuia);

    for (let i = 0; i < this.opciones.guia.length; i += 1) {
      const item = this.opciones.guia[i];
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

    const tituloChat = crearTexto(
      this.opciones.tituloChat ?? "Chat de la arena",
      11.5,
      "#ff9bad",
      true,
    );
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

  private construirCombo(escenario: Container): void {
    this.textoCombo.anchor.set(0.5);
    this.bannerCombo.addChild(this.fondoCombo, this.textoCombo);
    this.bannerCombo.position.set(ANCHO / 2, 82);
    this.bannerCombo.visible = false;
    escenario.addChild(this.bannerCombo);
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
    this.bannerGanador.position.set(
      ANCHO / 2,
      this.opciones.centroBannerY ?? 415,
    );
    this.bannerGanador.visible = false;
    escenario.addChild(this.bannerGanador);
  }
}
