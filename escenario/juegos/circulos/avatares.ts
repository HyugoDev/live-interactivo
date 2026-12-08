import { Assets, Texture } from "pixi.js";

export const TTL_AVATAR_INACTIVO_SEG = 60;
export const MAX_AVATARES_CACHE = 40;

interface EntradaAvatar {
  usos: number;
  pendientes: number;
  ultimoUso: number;
}

export interface AdaptadorAssets {
  cargar(url: string): Promise<Texture | null | undefined>;
  descargar(url: string): Promise<void>;
}

const adaptadorPorDefecto: AdaptadorAssets = {
  cargar(url: string): Promise<Texture | null | undefined> {
    return Assets.load<Texture>({ src: url, parser: "texture" });
  },
  descargar(url: string): Promise<void> {
    return Assets.unload(url);
  },
};

export class CacheAvatares {
  private readonly entradas = new Map<string, EntradaAvatar>();
  private destruido = false;

  constructor(
    private readonly adaptador: AdaptadorAssets = adaptadorPorDefecto,
    private readonly ttlInactivoSeg = TTL_AVATAR_INACTIVO_SEG,
    private readonly maxEntradas = MAX_AVATARES_CACHE,
  ) {}

  get cantidad(): number {
    return this.entradas.size;
  }

  async cargar(
    url: string,
    ahora: number,
    estaVigente: () => boolean,
    urlSigueEnRoster: (url: string) => boolean,
  ): Promise<Texture | undefined> {
    if (this.destruido) {
      return undefined;
    }

    let entrada = this.entradas.get(url);
    if (!entrada) {
      entrada = { usos: 0, pendientes: 0, ultimoUso: ahora };
      this.entradas.set(url, entrada);
    }
    entrada.pendientes += 1;
    entrada.ultimoUso = ahora;

    try {
      const textura = await this.adaptador.cargar(url);
      entrada.pendientes = Math.max(0, entrada.pendientes - 1);
      entrada.ultimoUso = ahora;

      if (!textura || this.destruido || !estaVigente()) {
        if (
          entrada.usos === 0 &&
          entrada.pendientes === 0 &&
          (this.destruido || !urlSigueEnRoster(url))
        ) {
          this.descargarEntrada(url);
        }
        return undefined;
      }

      entrada.usos += 1;
      return textura;
    } catch (error) {
      entrada.pendientes = Math.max(0, entrada.pendientes - 1);
      if (entrada.usos === 0 && entrada.pendientes === 0) {
        this.entradas.delete(url);
      }
      throw error;
    }
  }

  liberar(
    url: string,
    ahora: number,
    urlSigueEnRoster: (url: string) => boolean,
  ): void {
    const entrada = this.entradas.get(url);
    if (!entrada) {
      return;
    }

    entrada.usos = Math.max(0, entrada.usos - 1);
    entrada.ultimoUso = ahora;

    if (
      entrada.usos === 0 &&
      entrada.pendientes === 0 &&
      (this.destruido || !urlSigueEnRoster(url))
    ) {
      this.descargarEntrada(url);
    }
  }

  limpiarInactivos(
    ahora: number,
    urlSigueEnRoster: (url: string) => boolean,
  ): void {
    for (const [url, entrada] of this.entradas) {
      if (entrada.usos > 0 || entrada.pendientes > 0) {
        continue;
      }
      if (
        !urlSigueEnRoster(url) ||
        ahora - entrada.ultimoUso >= this.ttlInactivoSeg
      ) {
        this.descargarEntrada(url);
      }
    }

    if (this.entradas.size <= this.maxEntradas) {
      return;
    }

    const candidatos = Array.from(this.entradas.entries())
      .filter(([, entrada]) => entrada.usos === 0 && entrada.pendientes === 0)
      .sort((a, b) => a[1].ultimoUso - b[1].ultimoUso);

    for (const [url] of candidatos) {
      if (this.entradas.size <= this.maxEntradas) {
        break;
      }
      this.descargarEntrada(url);
    }
  }

  destruir(): void {
    this.destruido = true;
    for (const [url, entrada] of Array.from(this.entradas.entries())) {
      if (entrada.pendientes === 0) {
        this.descargarEntrada(url);
      }
    }
  }

  private descargarEntrada(url: string): void {
    this.entradas.delete(url);
    void this.adaptador.descargar(url).catch((error) => {
      console.warn(`No se pudo liberar la textura de avatar ${url}.`, error);
    });
  }
}
