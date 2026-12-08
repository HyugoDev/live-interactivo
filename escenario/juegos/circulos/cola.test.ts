import { describe, expect, it } from "vitest";
import { ColaEspera } from "./cola.ts";

describe("ColaEspera", () => {
  it("encola usuarios únicos en orden FIFO y actualiza su avatar sin duplicar", () => {
    const cola = new ColaEspera();

    expect(cola.encolar("Luna")).toBe(1);
    expect(cola.encolar("Sol", "https://example.com/sol.png")).toBe(2);
    expect(cola.encolar("Luna", "https://example.com/luna.png")).toBe(1);
    expect(cola.longitud).toBe(2);

    expect(cola.tomarSiguientes(1)).toEqual([
      { usuario: "Luna", avatar: "https://example.com/luna.png" },
    ]);
    expect(cola.longitud).toBe(1);
    expect(cola.tiene("Luna")).toBe(false);
    expect(cola.tiene("Sol")).toBe(true);
  });

  it("respeta el límite máximo de cola", () => {
    const cola = new ColaEspera(2);

    expect(cola.encolar("Uno")).toBe(1);
    expect(cola.encolar("Dos")).toBe(2);
    expect(cola.encolar("Tres")).toBe(0);
    expect(cola.longitud).toBe(2);
  });
});
