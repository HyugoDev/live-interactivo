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
  const margenPared = celula.radio + 130;
  if (celula.x < margenPared) {
    const t = Math.min(1, (margenPared - celula.x) / 130);
    paredX += t * t * 5.5;
  } else if (celula.x > mapaAncho - margenPared) {
    const t = Math.min(1, (celula.x - (mapaAncho - margenPared)) / 130);
    paredX -= t * t * 5.5;
  }
  if (celula.y < margenPared) {
    const t = Math.min(1, (margenPared - celula.y) / 130);
    paredY += t * t * 5.5;
  } else if (celula.y > mapaAlto - margenPared) {
    const t = Math.min(1, (celula.y - (mapaAlto - margenPared)) / 130);
    paredY -= t * t * 5.5;
  }

  let deslizX = 0;
  let deslizY = 0;
  if (maxUrgencia > 0.15 && (paredX !== 0 || paredY !== 0)) {
    const haciaCentroX = (mapaAncho * 0.5 - celula.x) / mapaAncho;
    const haciaCentroY = (mapaAlto * 0.5 - celula.y) / mapaAlto;
    const magPared = Math.sqrt(paredX * paredX + paredY * paredY) || 1;
    const tangente1X = -paredY / magPared;
    const tangente1Y = paredX / magPared;
    const prefX = amenazaX + haciaCentroX * 0.35;
    const prefY = amenazaY + haciaCentroY * 0.35;
    const signo = tangente1X * prefX + tangente1Y * prefY >= 0 ? 1 : -1;
    deslizX = tangente1X * signo * 2.4 * maxUrgencia;
    deslizY = tangente1Y * signo * 2.4 * maxUrgencia;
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
    const factorRefugio = mejorRefugioDist < 22 ? 0.25 : 1.65 * maxUrgencia;
    virusX += refugioDx * factorRefugio;
    virusY += refugioDy * factorRefugio;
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

  if (celula.x <= celula.radio + 18 && fx < 0) {
    fx = 0;
  } else if (celula.x >= mapaAncho - celula.radio - 18 && fx > 0) {
    fx = 0;
  }
  if (celula.y <= celula.radio + 18 && fy < 0) {
    fy = 0;
  } else if (celula.y >= mapaAlto - celula.radio - 18 && fy > 0) {
    fy = 0;
  }

  let mag = Math.sqrt(fx * fx + fy * fy);
  if (mag < 0.001) {
    fx = mapaAncho * 0.5 - celula.x;
    fy = mapaAlto * 0.5 - celula.y;
    mag = Math.sqrt(fx * fx + fy * fy) || 1;
  }

  const dirX = fx / mag;
  const dirY = fy / mag;
  const desVx = dirX * velObjetivo;
  const desVy = dirY * velObjetivo;

  const tasaRespuesta = conImpulso ? 9.5 : 6.2;
  const respuesta = 1 - Math.exp(-tasaRespuesta * dt);
  celula.vx += (desVx - celula.vx) * respuesta;
  celula.vy += (desVy - celula.vy) * respuesta;

  const velocidad = Math.sqrt(celula.vx * celula.vx + celula.vy * celula.vy);
  const topeFisico = velObjetivo * 2.4;
  if (velocidad > topeFisico) {
    celula.vx = (celula.vx / velocidad) * topeFisico;
    celula.vy = (celula.vy / velocidad) * topeFisico;
  }
}
