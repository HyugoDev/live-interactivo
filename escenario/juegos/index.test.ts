import { describe, expect, it } from "vitest";
import { leerOpcionesJuego } from "./index.ts";

describe("leerOpcionesJuego", () => {
  it("lee duración, máximo y audio válidos desde query params", () => {
    expect(leerOpcionesJuego("?duracion=120&max=20")).toEqual({
      duracionRonda: 120,
      maxParticipantes: 20,
      audio: true,
    });
    expect(leerOpcionesJuego("?duracion=90&max=12&audio=0")).toEqual({
      duracionRonda: 90,
      maxParticipantes: 12,
      audio: false,
    });
    expect(leerOpcionesJuego("?audio=false")).toEqual({
      duracionRonda: undefined,
      maxParticipantes: undefined,
      audio: false,
    });
  });

  it("acota valores fuera de rango e ignora parámetros inválidos", () => {
    expect(leerOpcionesJuego("?duracion=9999&max=500")).toEqual({
      duracionRonda: 3600,
      maxParticipantes: 100,
      audio: true,
    });
    expect(leerOpcionesJuego("?duracion=0&max=-3")).toEqual({
      duracionRonda: undefined,
      maxParticipantes: undefined,
      audio: true,
    });
    expect(leerOpcionesJuego("?duracion=abc&max=1.5")).toEqual({
      duracionRonda: undefined,
      maxParticipantes: undefined,
      audio: true,
    });
  });
});
