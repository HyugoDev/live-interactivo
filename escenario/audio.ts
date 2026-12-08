export type TipoSonidoRegalo = "rosa" | "galaxia" | "escudo" | "corona";

interface WindowConAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

export class AudioArena {
  private contexto?: AudioContext;
  private readonly ultimoDisparo = new Map<string, number>();
  private destruido = false;

  constructor(private readonly habilitado = true) {}

  get activo(): boolean {
    return this.habilitado && !this.destruido;
  }

  reproducirAbsorcion(): void {
    const ctx = this.obtenerContexto("absorcion", 65);
    if (!ctx) {
      return;
    }
    this.tocarTono(ctx, "triangle", 330, 660, 0.09, 0.09, 0);
  }

  reproducirVirus(): void {
    const ctx = this.obtenerContexto("virus", 90);
    if (!ctx) {
      return;
    }
    this.tocarTono(ctx, "sawtooth", 420, 110, 0.16, 0.07, 0);
  }

  reproducirRegalo(tipo: TipoSonidoRegalo, esCombo = false): void {
    const ctx = this.obtenerContexto(`regalo:${tipo}`, 70);
    if (!ctx) {
      return;
    }

    if (tipo === "rosa") {
      this.tocarTono(ctx, "sine", 523.25, 783.99, 0.12, 0.09, 0);
    } else if (tipo === "escudo") {
      this.tocarTono(ctx, "triangle", 392.0, 587.33, 0.14, 0.09, 0);
      this.tocarTono(ctx, "sine", 587.33, 783.99, 0.12, 0.07, 0.06);
    } else if (tipo === "corona") {
      this.tocarTono(ctx, "triangle", 440, 554.37, 0.1, 0.08, 0);
      this.tocarTono(ctx, "triangle", 554.37, 659.25, 0.1, 0.08, 0.07);
      this.tocarTono(ctx, "sine", 880, 1174.66, 0.16, 0.09, 0.14);
    } else {
      this.tocarTono(ctx, "sine", 523.25, 659.25, 0.11, 0.08, 0);
      this.tocarTono(ctx, "sine", 659.25, 987.77, 0.14, 0.08, 0.07);
    }

    if (esCombo) {
      this.tocarTono(ctx, "sine", 1046.5, 1318.51, 0.14, 0.08, 0.16);
    }
  }

  reproducirVictoria(): void {
    const ctx = this.obtenerContexto("victoria", 500);
    if (!ctx) {
      return;
    }
    const notas = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notas.length; i += 1) {
      this.tocarTono(
        ctx,
        "triangle",
        notas[i],
        notas[i],
        0.14,
        0.09,
        i * 0.085,
      );
    }
  }

  destruir(): void {
    if (this.destruido) {
      return;
    }
    this.destruido = true;
    const ctx = this.contexto;
    this.contexto = undefined;
    if (ctx && ctx.state !== "closed") {
      void ctx.close().catch(() => {});
    }
  }

  private obtenerContexto(
    clave: string,
    enfriamientoMs: number,
  ): AudioContext | undefined {
    if (!this.activo || typeof window === "undefined") {
      return undefined;
    }

    const ahora = performance.now();
    const anterior = this.ultimoDisparo.get(clave) ?? -Infinity;
    if (ahora - anterior < enfriamientoMs) {
      return undefined;
    }
    this.ultimoDisparo.set(clave, ahora);

    if (!this.contexto) {
      const Ctor =
        window.AudioContext ?? (window as WindowConAudio).webkitAudioContext;
      if (!Ctor) {
        return undefined;
      }
      try {
        this.contexto = new Ctor();
      } catch {
        return undefined;
      }
    }

    if (this.contexto.state === "suspended") {
      void this.contexto.resume().catch(() => {});
    }
    return this.contexto;
  }

  private tocarTono(
    ctx: AudioContext,
    tipo: OscillatorType,
    frecuenciaInicio: number,
    frecuenciaFin: number,
    duracion: number,
    volumen: number,
    retraso: number,
  ): void {
    const inicio = ctx.currentTime + retraso;
    const fin = inicio + duracion;
    const oscilador = ctx.createOscillator();
    const ganancia = ctx.createGain();

    oscilador.type = tipo;
    oscilador.frequency.setValueAtTime(frecuenciaInicio, inicio);
    if (frecuenciaFin !== frecuenciaInicio) {
      oscilador.frequency.exponentialRampToValueAtTime(
        Math.max(20, frecuenciaFin),
        fin,
      );
    }

    ganancia.gain.setValueAtTime(0.0001, inicio);
    ganancia.gain.linearRampToValueAtTime(volumen, inicio + 0.015);
    ganancia.gain.exponentialRampToValueAtTime(0.0001, fin);

    oscilador.connect(ganancia);
    ganancia.connect(ctx.destination);
    oscilador.start(inicio);
    oscilador.stop(fin + 0.02);
  }
}
