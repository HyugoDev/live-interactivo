import { MASA_INICIAL } from "./estado.ts";

export interface CelulaIA {
  id: number;
  usuario: string;
  vida: number;
  masa: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radio: number;
  fusionDisponible: number;
  inmuneVirusHasta: number;
  impulsoHasta: number;
  rumboX?: number;
  rumboY?: number;
}

export interface VirusIA {
  x: number;
  y: number;
  radio: number;
}

export interface ComidaIA {
  x: number;
  y: number;
  masa: number;
}

export class GrillaComida {
  readonly columnas: number;
  readonly filas: number;
  readonly tamanoCelda: number;
  private readonly sectores: number[][];
  private readonly sectorPorPellet: Int32Array;

  constructor(
    anchoMapa: number,
    altoMapa: number,
    cantidadPellets: number,
    tamanoCelda = 200,
  ) {
    this.tamanoCelda = tamanoCelda;
    this.columnas = Math.max(1, Math.ceil(anchoMapa / tamanoCelda));
    this.filas = Math.max(1, Math.ceil(altoMapa / tamanoCelda));
    const total = this.columnas * this.filas;
    this.sectores = Array.from({ length: total }, () => []);
    this.sectorPorPellet = new Int32Array(cantidadPellets).fill(-1);
  }

  actualizarPellet(indicePellet: number, x: number, y: number): void {
    const nuevoSector = this.indiceSector(x, y);
    const anterior = this.sectorPorPellet[indicePellet];
    if (anterior === nuevoSector) {
      return;
    }

    if (anterior >= 0) {
      const lista = this.sectores[anterior];
      const pos = lista.indexOf(indicePellet);
      if (pos >= 0) {
        const ultimo = lista.pop()!;
        if (pos < lista.length) {
          lista[pos] = ultimo;
        }
      }
    }

    this.sectores[nuevoSector].push(indicePellet);
    this.sectorPorPellet[indicePellet] = nuevoSector;
  }

  obtenerSector(col: number, fila: number): readonly number[] {
    return this.sectores[fila * this.columnas + col];
  }

  columnaDe(x: number): number {
    return Math.max(
      0,
      Math.min(this.columnas - 1, Math.floor(x / this.tamanoCelda)),
    );
  }

  filaDe(y: number): number {
    return Math.max(
      0,
      Math.min(this.filas - 1, Math.floor(y / this.tamanoCelda)),
    );
  }

  private indiceSector(x: number, y: number): number {
    return this.filaDe(y) * this.columnas + this.columnaDe(x);
  }
}

export function calcularVelocidadMaxima(masa: number): number {
  const proporcion = Math.max(1, masa / MASA_INICIAL);
  return Math.max(42, 195 / Math.pow(proporcion, 0.13));
}

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.max(minimo, Math.min(maximo, valor));
}

function estaBajoVirus(
  x: number,
  y: number,
  virus: readonly VirusIA[],
): boolean {
  for (let i = 0; i < virus.length; i += 1) {
    const v = virus[i];
    const dx = v.x - x;
    const dy = v.y - y;
    const radioSeguro = v.radio * 0.92;
    if (dx * dx + dy * dy <= radioSeguro * radioSeguro) {
      return true;
    }
  }
  return false;
}

function buscarMejorComida(
  celula: CelulaIA,
  grilla: GrillaComida,
  comida: readonly ComidaIA[],
): ComidaIA | undefined {
  if (comida.length === 0) {
    return undefined;
  }

  const colCentro = grilla.columnaDe(celula.x);
  const filaCentro = grilla.filaDe(celula.y);
  let mejor: ComidaIA | undefined;
  let mejorPuntaje = -1;

  for (let radioSectores = 1; radioSectores <= 3; radioSectores += 2) {
    const colMin = Math.max(0, colCentro - radioSectores);
    const colMax = Math.min(grilla.columnas - 1, colCentro + radioSectores);
    const filaMin = Math.max(0, filaCentro - radioSectores);
    const filaMax = Math.min(grilla.filas - 1, filaCentro + radioSectores);

    for (let f = filaMin; f <= filaMax; f += 1) {
      for (let c = colMin; c <= colMax; c += 1) {
        const indices = grilla.obtenerSector(c, f);
        if (indices.length === 0) {
          continue;
        }
        const bonoDensidad = 1 + Math.min(8, indices.length - 1) * 0.12;
        for (let i = 0; i < indices.length; i += 1) {
          const pellet = comida[indices[i]];
          const dx = pellet.x - celula.x;
          const dy = pellet.y - celula.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const puntaje = bonoDensidad / (dist + 40);
          if (puntaje > mejorPuntaje) {
            mejorPuntaje = puntaje;
            mejor = pellet;
          }
        }
      }
    }

    if (mejor) {
      return mejor;
    }
  }

  let distMin = Number.POSITIVE_INFINITY;
  for (let i = 0; i < comida.length; i += 1) {
    const pellet = comida[i];
    const dx = pellet.x - celula.x;
    const dy = pellet.y - celula.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < distMin) {
      distMin = d2;
      mejor = pellet;
    }
  }
  return mejor;
}

export function buscarPresaViable(
  celula: CelulaIA,
  celulas: readonly CelulaIA[],
  virus: readonly VirusIA[],
  mapaAncho: number,
  mapaAlto: number,
  tiempoJuego: number,
  rangoExtra = 0,
  masaMinimaVirus = 400,
): CelulaIA | undefined {
  const conImpulso = tiempoJuego < celula.impulsoHasta;
  const velPropia =
    calcularVelocidadMaxima(celula.masa) * (conImpulso ? 1.55 : 1);
  const soyGrande = celula.masa >= masaMinimaVirus;
  const rangoBase = 440 + celula.radio * 2.4 + rangoExtra;

  let mejorPresa: CelulaIA | undefined;
  let mejorPuntaje = -1;

  for (let i = 0; i < celulas.length; i += 1) {
    const candidata = celulas[i];
    if (
      candidata.vida <= 0 ||
      candidata.usuario === celula.usuario ||
      celula.masa < candidata.masa * 1.25
    ) {
      continue;
    }

    const dx = candidata.x - celula.x;
    const dy = candidata.y - celula.y;
    const distCentro = Math.sqrt(dx * dx + dy * dy);
    const distBorde = Math.max(1, distCentro - celula.radio - candidata.radio);
    if (distBorde > rangoBase) {
      continue;
    }

    if (soyGrande && estaBajoVirus(candidata.x, candidata.y, virus)) {
      continue;
    }

    const presaConImpulso = tiempoJuego < candidata.impulsoHasta;
    const velPresa =
      calcularVelocidadMaxima(candidata.masa) * (presaConImpulso ? 1.55 : 1);
    const ratioVel = velPropia / Math.max(1, velPresa);
    const cercaPared =
      candidata.x < 160 ||
      candidata.x > mapaAncho - 160 ||
      candidata.y < 160 ||
      candidata.y > mapaAlto - 160;

    if (
      !conImpulso &&
      ratioVel < 0.72 &&
      distBorde > celula.radio * 1.35 &&
      !cercaPared
    ) {
      continue;
    }

    const valorMasa = Math.min(candidata.masa, 800);
    const puntaje =
      (valorMasa / (distBorde + 60)) *
      Math.min(1.4, ratioVel) *
      (cercaPared ? 1.35 : 1);
    if (puntaje > mejorPuntaje) {
      mejorPuntaje = puntaje;
      mejorPresa = candidata;
    }
  }

  return mejorPresa;
}

export function actualizarVelocidadIA(
  celula: CelulaIA,
  celulas: readonly CelulaIA[],
  virus: readonly VirusIA[],
  grillaComida: GrillaComida,
  comida: readonly ComidaIA[],
  mapaAncho: number,
  mapaAlto: number,
  tiempoJuego: number,
  masaMinimaVirus: number,
  dt: number,
): void {
  let amenazaX = 0;
  let amenazaY = 0;
  let maxUrgencia = 0;
  let cautelaX = 0;
  let cautelaY = 0;

  let hermanosX = 0;
  let hermanosY = 0;

  for (let i = 0; i < celulas.length; i += 1) {
    const otra = celulas[i];
    if (otra === celula || otra.vida <= 0) {
      continue;
    }

    const dx = otra.x - celula.x;
    const dy = otra.y - celula.y;
    const distCentro = Math.sqrt(dx * dx + dy * dy) || 0.001;
    const distBorde = Math.max(0, distCentro - otra.radio - celula.radio);

    if (otra.usuario === celula.usuario) {
      const sumaRadios = celula.radio + otra.radio;
      const listaParaFusion =
        tiempoJuego >= celula.fusionDisponible &&
        tiempoJuego >= otra.fusionDisponible;
      if (listaParaFusion) {
        hermanosX += (dx / distCentro) * 1.9;
        hermanosY += (dy / distCentro) * 1.9;
      } else if (distCentro < sumaRadios * 0.92) {
        const empuje = (1 - distCentro / (sumaRadios * 0.92)) * 1.4;
        hermanosX -= (dx / distCentro) * empuje;
        hermanosY -= (dy / distCentro) * empuje;
      } else if (distCentro > sumaRadios * 3.0) {
        hermanosX += (dx / distCentro) * 0.35;
        hermanosY += (dy / distCentro) * 0.35;
      }
      continue;
    }

    if (otra.masa >= celula.masa * 1.25) {
      const rangoPeligro =
        250 + otra.radio * 1.35 + (tiempoJuego < otra.impulsoHasta ? 120 : 0);
      if (distBorde < rangoPeligro) {
        const urgencia = 1 - distBorde / rangoPeligro;
        const peso = (0.8 + urgencia * 4.5) * urgencia;
        amenazaX -= (dx / distCentro) * peso;
        amenazaY -= (dy / distCentro) * peso;
        if (urgencia > maxUrgencia) {
          maxUrgencia = urgencia;
        }
      }
    } else if (otra.masa >= celula.masa * 1.05 && distBorde < 90) {
      const pesoCautela = (1 - distBorde / 90) * 0.65;
      cautelaX -= (dx / distCentro) * pesoCautela;
      cautelaY -= (dy / distCentro) * pesoCautela;
    }
  }

  let paredX = 0;
  let paredY = 0;
  const margenPared = celula.radio + (maxUrgencia > 0.15 ? 115 : 70);
  const pesoPared = maxUrgencia > 0.15 ? 4.8 : 2.8;
  const cercaIzq = celula.x < margenPared;
  const cercaDer = celula.x > mapaAncho - margenPared;
  const cercaArr = celula.y < margenPared;
  const cercaAbj = celula.y > mapaAlto - margenPared;
  if (cercaIzq) {
    const t = Math.min(
      1,
      (margenPared - celula.x) / Math.max(1, margenPared - celula.radio),
    );
    paredX += t * t * pesoPared;
  } else if (cercaDer) {
    const t = Math.min(
      1,
      (celula.x - (mapaAncho - margenPared)) /
        Math.max(1, margenPared - celula.radio),
    );
    paredX -= t * t * pesoPared;
  }
  if (cercaArr) {
    const t = Math.min(
      1,
      (margenPared - celula.y) / Math.max(1, margenPared - celula.radio),
    );
    paredY += t * t * pesoPared;
  } else if (cercaAbj) {
    const t = Math.min(
      1,
      (celula.y - (mapaAlto - margenPared)) /
        Math.max(1, margenPared - celula.radio),
    );
    paredY -= t * t * pesoPared;
  }

  let deslizX = 0;
  let deslizY = 0;
  if (maxUrgencia > 0.15 && (paredX !== 0 || paredY !== 0)) {
    const magPared = Math.sqrt(paredX * paredX + paredY * paredY) || 1;
    const tangente1X = -paredY / magPared;
    const tangente1Y = paredX / magPared;
    const enEsquina = (cercaIzq || cercaDer) && (cercaArr || cercaAbj);
    let signo: number;
    if (enEsquina) {
      // En esquina, escapar hacia el eje menos amenazado o mantener el rumbo actual
      const salidaX = cercaIzq ? 1 : -1;
      const salidaY = cercaArr ? 1 : -1;
      const velMag = Math.sqrt(celula.vx * celula.vx + celula.vy * celula.vy);
      if (velMag > 15) {
        signo = tangente1X * celula.vx + tangente1Y * celula.vy >= 0 ? 1 : -1;
      } else {
        const elegirX =
          amenazaX * salidaX >= amenazaY * salidaY ||
          (Math.abs(amenazaX * salidaX - amenazaY * salidaY) < 0.05 &&
            celula.id % 2 === 0);
        if (elegirX) {
          signo = tangente1X * salidaX >= 0 ? 1 : -1;
        } else {
          signo = tangente1Y * salidaY >= 0 ? 1 : -1;
        }
      }
    } else {
      const velMag = Math.sqrt(celula.vx * celula.vx + celula.vy * celula.vy);
      if (velMag > 20) {
        signo = tangente1X * celula.vx + tangente1Y * celula.vy >= 0 ? 1 : -1;
      } else {
        const haciaCentroX = (mapaAncho * 0.5 - celula.x) / mapaAncho;
        const haciaCentroY = (mapaAlto * 0.5 - celula.y) / mapaAlto;
        const prefX = amenazaX + haciaCentroX * 0.35;
        const prefY = amenazaY + haciaCentroY * 0.35;
        signo = tangente1X * prefX + tangente1Y * prefY >= 0 ? 1 : -1;
      }
    }
    deslizX = tangente1X * signo * 2.8 * maxUrgencia;
    deslizY = tangente1Y * signo * 2.8 * maxUrgencia;
  }

  let virusX = 0;
  let virusY = 0;
  const vulnerableVirus =
    celula.masa >= masaMinimaVirus && tiempoJuego >= celula.inmuneVirusHasta;
  let mejorRefugioDist = Number.POSITIVE_INFINITY;
  let refugioDx = 0;
  let refugioDy = 0;

  for (let i = 0; i < virus.length; i += 1) {
    const v = virus[i];
    const dx = v.x - celula.x;
    const dy = v.y - celula.y;
    const distCentro = Math.sqrt(dx * dx + dy * dy) || 0.001;
    const distBorde = distCentro - v.radio - celula.radio;

    if (vulnerableVirus) {
      const rangoVirus = 155;
      if (distBorde < rangoVirus) {
        const u = 1 - Math.max(0, distBorde) / rangoVirus;
        const peso = (0.9 + u * 4.2) * u;
        virusX -= (dx / distCentro) * peso;
        virusY -= (dy / distCentro) * peso;
      }
    } else if (
      celula.masa < masaMinimaVirus &&
      maxUrgencia > 0.3 &&
      distCentro < 300
    ) {
      const alineacion = dx * amenazaX + dy * amenazaY;
      if (alineacion >= -0.25 && distCentro < mejorRefugioDist) {
        mejorRefugioDist = distCentro;
        refugioDx = dx / distCentro;
        refugioDy = dy / distCentro;
      }
    }
  }

  if (mejorRefugioDist < Number.POSITIVE_INFINITY) {
    if (mejorRefugioDist < 26) {
      const giro = celula.id % 2 === 0 ? 1 : -1;
      virusX += -refugioDy * giro * 0.9;
      virusY += refugioDx * giro * 0.9;
    } else {
      const factorRefugio = 1.65 * maxUrgencia;
      virusX += refugioDx * factorRefugio;
      virusY += refugioDy * factorRefugio;
    }
  }

  const conImpulso = tiempoJuego < celula.impulsoHasta;
  const velMaxBase = calcularVelocidadMaxima(celula.masa);
  const velObjetivo = velMaxBase * (conImpulso ? 1.55 : 1);

  let cazaX = 0;
  let cazaY = 0;
  let cazando = false;
  if (maxUrgencia < (conImpulso ? 0.85 : 0.7)) {
    const presa = buscarPresaViable(
      celula,
      celulas,
      virus,
      mapaAncho,
      mapaAlto,
      tiempoJuego,
      conImpulso ? 350 : 0,
      masaMinimaVirus,
    );
    if (presa) {
      const dx = presa.x - celula.x;
      const dy = presa.y - celula.y;
      const distBorde = Math.max(
        1,
        Math.sqrt(dx * dx + dy * dy) - celula.radio - presa.radio,
      );
      const tLead = Math.min(0.6, distBorde / Math.max(60, velObjetivo));
      const objX = limitar(
        presa.x + presa.vx * tLead,
        celula.radio,
        mapaAncho - celula.radio,
      );
      const objY = limitar(
        presa.y + presa.vy * tLead,
        celula.radio,
        mapaAlto - celula.radio,
      );
      const ldx = objX - celula.x;
      const ldy = objY - celula.y;
      const ldist = Math.sqrt(ldx * ldx + ldy * ldy) || 1;
      const pesoCaza = (conImpulso ? 2.6 : 1.45) * (1 - maxUrgencia * 0.65);
      cazaX = (ldx / ldist) * pesoCaza;
      cazaY = (ldy / ldist) * pesoCaza;
      cazando = true;
    }
  }

  let comidaX = 0;
  let comidaY = 0;
  const pellet = buscarMejorComida(celula, grillaComida, comida);
  if (pellet) {
    const dx = pellet.x - celula.x;
    const dy = pellet.y - celula.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const pesoComida = (cazando ? 0.28 : 1.35) * (1 - maxUrgencia * 0.85);
    comidaX = (dx / dist) * pesoComida;
    comidaY = (dy / dist) * pesoComida;
  }

  const factorCalma = 1 - maxUrgencia * 0.7;
  let fx =
    amenazaX +
    cautelaX +
    paredX +
    deslizX +
    virusX +
    cazaX +
    comidaX +
    hermanosX * factorCalma;
  let fy =
    amenazaY +
    cautelaY +
    paredY +
    deslizY +
    virusY +
    cazaY +
    comidaY +
    hermanosY * factorCalma;

  // Deslizar a lo largo de la pared siempre que las fuerzas choquen contra el borde
  if (paredX !== 0 || paredY !== 0) {
    const magPared = Math.sqrt(paredX * paredX + paredY * paredY) || 1;
    const normParedX = paredX / magPared;
    const normParedY = paredY / magPared;
    const proyeccion = fx * normParedX + fy * normParedY;
    if (proyeccion < 0.25) {
      const tangenteX = -normParedY;
      const tangenteY = normParedX;
      const velMag = Math.sqrt(celula.vx * celula.vx + celula.vy * celula.vy);
      let signo: number;
      if (velMag > 15) {
        signo = tangenteX * celula.vx + tangenteY * celula.vy >= 0 ? 1 : -1;
      } else {
        const refX = (mapaAncho * 0.5 - celula.x) / mapaAncho;
        const refY = (mapaAlto * 0.5 - celula.y) / mapaAlto;
        signo =
          tangenteX * (fx + refX) + tangenteY * (fy + refY) >= 0
            ? 1
            : celula.id % 2 === 0
              ? 1
              : -1;
      }
      const empujeTangente = Math.max(0.85, 1.4 - proyeccion);
      fx += tangenteX * signo * empujeTangente;
      fy += tangenteY * signo * empujeTangente;
    }
  }

  const tocandoIzq = celula.x <= celula.radio + 18;
  const tocandoDer = celula.x >= mapaAncho - celula.radio - 18;
  const tocandoArr = celula.y <= celula.radio + 18;
  const tocandoAbj = celula.y >= mapaAlto - celula.radio - 18;

  if (tocandoIzq && fx < 0) {
    fx = 0;
  } else if (tocandoDer && fx > 0) {
    fx = 0;
  }
  if (tocandoArr && fy < 0) {
    fy = 0;
  } else if (tocandoAbj && fy > 0) {
    fy = 0;
  }

  let mag = Math.sqrt(fx * fx + fy * fy);
  if (mag < 0.35) {
    const velMag = Math.sqrt(celula.vx * celula.vx + celula.vy * celula.vy);
    const giro = celula.id % 2 === 0 ? 1 : -1;
    let inerciaX = celula.rumboX ?? 0;
    let inerciaY = celula.rumboY ?? 0;
    if (velMag > 8) {
      inerciaX = celula.vx / velMag;
      inerciaY = celula.vy / velMag;
    } else if (inerciaX === 0 && inerciaY === 0) {
      const angulo = celula.id * 2.39996 + tiempoJuego * 0.65;
      inerciaX = Math.cos(angulo);
      inerciaY = Math.sin(angulo);
    }

    // Romper empates opuestos con una componente perpendicular suave
    const rotadoX = inerciaX * 0.85 - inerciaY * 0.52 * giro;
    const rotadoY = inerciaY * 0.85 + inerciaX * 0.52 * giro;
    fx += rotadoX * 1.1;
    fy += rotadoY * 1.1;

    if (tocandoIzq && fx < 0) {
      fx = 0.4;
    } else if (tocandoDer && fx > 0) {
      fx = -0.4;
    }
    if (tocandoArr && fy < 0) {
      fy = 0.4;
    } else if (tocandoAbj && fy > 0) {
      fy = -0.4;
    }
    mag = Math.sqrt(fx * fx + fy * fy);
  }

  if (mag < 0.001) {
    fx = mapaAncho * 0.5 - celula.x;
    fy = mapaAlto * 0.5 - celula.y;
    mag = Math.sqrt(fx * fx + fy * fy) || 1;
  }

  const dirX = fx / mag;
  const dirY = fy / mag;
  celula.rumboX = dirX;
  celula.rumboY = dirY;

  const desVx = dirX * velObjetivo;
  const desVy = dirY * velObjetivo;

  const tasaRespuesta = conImpulso ? 9.5 : 6.2;
  const respuesta = 1 - Math.exp(-tasaRespuesta * dt);
  celula.vx += (desVx - celula.vx) * respuesta;
  celula.vy += (desVy - celula.vy) * respuesta;

  let velocidad = Math.sqrt(celula.vx * celula.vx + celula.vy * celula.vy);
  const velMinima = velObjetivo * 0.5;
  if (velocidad < velMinima) {
    const alineado = celula.vx * dirX + celula.vy * dirY;
    if (velocidad > 1 && alineado > 0) {
      const nx = (celula.vx / velocidad) * 0.4 + dirX * 0.6;
      const ny = (celula.vy / velocidad) * 0.4 + dirY * 0.6;
      const nMag = Math.sqrt(nx * nx + ny * ny) || 1;
      celula.vx = (nx / nMag) * velMinima;
      celula.vy = (ny / nMag) * velMinima;
    } else {
      const giro = celula.id % 2 === 0 ? 1 : -1;
      const nx = dirX - dirY * 0.35 * giro;
      const ny = dirY + dirX * 0.35 * giro;
      const nMag = Math.sqrt(nx * nx + ny * ny) || 1;
      celula.vx = (nx / nMag) * velMinima;
      celula.vy = (ny / nMag) * velMinima;
    }
    velocidad = velMinima;
  }

  const topeFisico = velObjetivo * 2.4;
  if (velocidad > topeFisico) {
    celula.vx = (celula.vx / velocidad) * topeFisico;
    celula.vy = (celula.vy / velocidad) * topeFisico;
  }
}
