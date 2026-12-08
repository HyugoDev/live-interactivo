import { describe, expect, it } from "vitest";
import { formatearNotaRonda, sanearComentario } from "./hud.ts";

describe("sanearComentario", () => {
  it("elimina caracteres de control, colapsa espacios y recorta mensajes largos", () => {
    expect(sanearComentario("Luna", "  \u0000Hola\n\tmundo!  ")).toBe(
      "Luna: Hola mundo!",
    );
    expect(sanearComentario("Luna", "   \u0007\n  ")).toBeUndefined();

    const largo = "a".repeat(80);
    const resultado = sanearComentario("UsuarioMuyLargo123456", largo);
    expect(resultado).toHaveLength(58);
    expect(resultado?.endsWith("…")).toBe(true);
  });
});

describe("formatearNotaRonda", () => {
  it("muestra minutos cuando la duración es múltiplo exacto y segundos en otro caso", () => {
    expect(formatearNotaRonda(180)).toBe("Rondas de 3 min");
    expect(formatearNotaRonda(120)).toBe("Rondas de 2 min");
    expect(formatearNotaRonda(90)).toBe("Rondas de 90 s");
  });
});
