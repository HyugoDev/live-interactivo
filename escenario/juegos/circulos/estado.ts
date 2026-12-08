export const MAX_JUGADORES = 30;
export const MAX_CELULAS_POR_JUGADOR = 16;
export const MASA_INICIAL = 10;
export const MASA_MAXIMA = 5000;
export const PERDIDA_MASA_POR_SEGUNDO = 0.002;
export const DURACION_RONDA = 180;
export const DURACION_FIN_RONDA = 4;

export interface Combatiente {
  usuario: string;
  vida: number;
  masa: number;
  bajas: number;
}

export interface PosicionCircular {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radio: number;
}

export interface EstadoRonda<T extends Combatiente> {
  jugadores: T[];
  usuarios: Set<string>;
  participantes: number;
  ganador: string | null;
  terminada: boolean;
  tiempoFinal: number;
}

export interface ResultadoClasificacion {
  usuario: string;
  masa: number;
  bajas: number;
}

export function crearEstadoRonda<T extends Combatiente>(): EstadoRonda<T> {
  return {
    jugadores: [],
    usuarios: new Set<string>(),
    participantes: 0,
    ganador: null,
    terminada: false,
    tiempoFinal: 0,
  };
}

export function agregarCombatiente<T extends Combatiente>(
  estado: EstadoRonda<T>,
  jugador: T,
  maxJugadores = MAX_JUGADORES,
): boolean {
  if (
    estado.terminada ||
    estado.usuarios.has(jugador.usuario) ||
    estado.usuarios.size >= maxJugadores
  ) {
    return false;
  }

  estado.usuarios.add(jugador.usuario);
  estado.jugadores.push(jugador);
  estado.participantes += 1;
  return true;
}

export function calcularRadioVisual(masa: number): number {
  return Math.sqrt(Math.max(0, Math.min(MASA_MAXIMA, masa))) * 2.6;
}

export function limitarPosicionAlMapa(
  cuerpo: PosicionCircular,
  ancho: number,
  alto: number,
): void {
  const maxX = Math.max(cuerpo.radio, ancho - cuerpo.radio);
  const maxY = Math.max(cuerpo.radio, alto - cuerpo.radio);
  if (cuerpo.x < cuerpo.radio) {
    cuerpo.x = cuerpo.radio;
    cuerpo.vx = Math.max(0, -cuerpo.vx * 0.7);
  } else if (cuerpo.x > maxX) {
    cuerpo.x = maxX;
    cuerpo.vx = Math.min(0, -cuerpo.vx * 0.7);
  }

  if (cuerpo.y < cuerpo.radio) {
    cuerpo.y = cuerpo.radio;
    cuerpo.vy = Math.max(0, -cuerpo.vy * 0.7);
  } else if (cuerpo.y > maxY) {
    cuerpo.y = maxY;
    cuerpo.vy = Math.min(0, -cuerpo.vy * 0.7);
  }
}

export function puedeAbsorber(
  masaDepredador: number,
  masaPresa: number,
  radioDepredador: number,
  distancia: number,
): boolean {
  return masaDepredador >= masaPresa * 1.25 && distancia < radioDepredador;
}

export function calcularMasaAbsorbida(
  masaDepredador: number,
  masaPresa: number,
): number {
  return Math.min(MASA_MAXIMA, Math.max(0, masaDepredador + masaPresa));
}

export function perderMasa(masa: number, dt: number): number {
  const masaActual = Math.min(MASA_MAXIMA, Math.max(MASA_INICIAL, masa));
  const fraccion = Math.max(0, 1 - PERDIDA_MASA_POR_SEGUNDO * dt);
  return Math.max(MASA_INICIAL, masaActual * fraccion);
}

export function repartirMasa(masa: number, cantidad: number): number[] {
  const partes = Math.max(
    1,
    Math.min(MAX_CELULAS_POR_JUGADOR, Math.floor(cantidad)),
  );
  const masaPorParte = masa / partes;
  const resultado = new Array<number>(partes).fill(masaPorParte);
  resultado[partes - 1] = masa - masaPorParte * (partes - 1);
  return resultado;
}

export function calcularClasificacion<T extends Combatiente>(
  celulas: readonly T[],
  limite = 10,
): ResultadoClasificacion[] {
  const masaPorUsuario = new Map<string, ResultadoClasificacion>();
  for (const celula of celulas) {
    if (celula.vida <= 0) {
      continue;
    }

    const resultado = masaPorUsuario.get(celula.usuario);
    if (resultado) {
      resultado.masa += celula.masa;
      resultado.bajas = Math.max(resultado.bajas, celula.bajas);
    } else {
      masaPorUsuario.set(celula.usuario, {
        usuario: celula.usuario,
        masa: celula.masa,
        bajas: celula.bajas,
      });
    }
  }

  return Array.from(masaPorUsuario.values())
    .sort((primero, segundo) => {
      return segundo.masa - primero.masa || segundo.bajas - primero.bajas;
    })
    .slice(0, limite);
}

export function actualizarFinRonda<T extends Combatiente>(
  estado: EstadoRonda<T>,
  dt: number,
): boolean {
  if (!estado.terminada) {
    return false;
  }

  estado.tiempoFinal = Math.max(0, estado.tiempoFinal - dt);
  if (estado.tiempoFinal > 0) {
    return false;
  }

  estado.jugadores.length = 0;
  estado.usuarios.clear();
  estado.participantes = 0;
  estado.ganador = null;
  estado.terminada = false;
  estado.tiempoFinal = 0;
  return true;
}
