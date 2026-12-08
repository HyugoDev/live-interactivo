import { describe, expect, it } from "vitest";
import { EventoLiveSchema } from "./eventos.ts";

describe("EventoLiveSchema", () => {
  it("valida entradas, comentarios y regalos del contrato", () => {
    expect(
      EventoLiveSchema.safeParse({
        tipo: "entra",
        usuario: "Luna",
        avatar: "https://example.com/avatar.png",
      }).success,
    ).toBe(true);
    expect(
      EventoLiveSchema.safeParse({
        tipo: "comentario",
        usuario: "Luna",
        texto: "¡Vamos!",
      }).success,
    ).toBe(true);
    expect(
      EventoLiveSchema.safeParse({
        tipo: "regalo",
        usuario: "Luna",
        regalo: "rose",
        cantidad: 2,
      }).success,
    ).toBe(true);
  });

  it("rechaza datos fuera del contrato", () => {
    expect(
      EventoLiveSchema.safeParse({
        tipo: "regalo",
        usuario: "Luna",
        regalo: "rose",
        cantidad: 0,
      }).success,
    ).toBe(false);
    expect(
      EventoLiveSchema.safeParse({
        tipo: "entra",
        usuario: "",
      }).success,
    ).toBe(false);
    expect(
      EventoLiveSchema.safeParse({ tipo: "seguir", usuario: "Luna" }).success,
    ).toBe(false);
  });
});
