import { describe, expect, it } from "vitest";
import { RosterLive } from "./roster.ts";

describe("RosterLive", () => {
  it("guarda entradas únicas en orden de llegada y actualiza avatar", () => {
    const roster = new RosterLive();

    roster.registrar({ tipo: "entra", usuario: "Luna" });
    roster.registrar({ tipo: "comentario", usuario: "Luna", texto: "Hola" });
    roster.registrar({
      tipo: "entra",
      usuario: "Sol",
      avatar: "https://example.com/sol.png",
    });
    roster.registrar({
      tipo: "entra",
      usuario: "Luna",
      avatar: "https://example.com/luna.png",
    });

    expect(roster.obtenerEntradas()).toEqual([
      {
        tipo: "entra",
        usuario: "Luna",
        avatar: "https://example.com/luna.png",
      },
      { tipo: "entra", usuario: "Sol", avatar: "https://example.com/sol.png" },
    ]);
  });

  it("respeta el límite máximo de entradas almacenadas", () => {
    const roster = new RosterLive(2);

    roster.registrar({ tipo: "entra", usuario: "Uno" });
    roster.registrar({ tipo: "entra", usuario: "Dos" });
    roster.registrar({ tipo: "entra", usuario: "Tres" });

    expect(roster.obtenerEntradas().map((entrada) => entrada.usuario)).toEqual([
      "Uno",
      "Dos",
    ]);
  });
});
