export interface EnEspera {
  usuario: string;
  avatar?: string;
}

export const MAX_COLA_ESPERA = 200;

export class ColaEspera {
  private readonly fila: EnEspera[] = [];
  private readonly porUsuario = new Map<string, EnEspera>();

  constructor(private readonly limite = MAX_COLA_ESPERA) {}

  get longitud(): number {
    return this.fila.length;
  }

  tiene(usuario: string): boolean {
    return this.porUsuario.has(usuario);
  }

  encolar(usuario: string, avatar?: string): number {
    const existente = this.porUsuario.get(usuario);
    if (existente) {
      if (avatar && existente.avatar !== avatar) {
        existente.avatar = avatar;
      }
      return this.fila.indexOf(existente) + 1;
    }

    if (this.fila.length >= this.limite) {
      return 0;
    }

    const entrada: EnEspera = { usuario, avatar };
    this.fila.push(entrada);
    this.porUsuario.set(usuario, entrada);
    return this.fila.length;
  }

  tomarSiguientes(cantidad: number): EnEspera[] {
    const n = Math.min(Math.max(0, Math.floor(cantidad)), this.fila.length);
    if (n === 0) {
      return [];
    }
    const elegidos = this.fila.splice(0, n);
    for (const entrada of elegidos) {
      this.porUsuario.delete(entrada.usuario);
    }
    return elegidos;
  }

  listar(): readonly EnEspera[] {
    return this.fila;
  }

  limpiar(): void {
    this.fila.length = 0;
    this.porUsuario.clear();
  }
}
