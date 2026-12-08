import { describe, expect, it } from "vitest";
import { leerUsuario } from "./usuario.ts";

describe("leerUsuario", () => {
  it("lee el usuario con --usuario <nombre> o --usuario=<nombre>", () => {
    expect(leerUsuario(["--usuario", "luna"])).toBe("luna");
    expect(leerUsuario(["--usuario=  sol  "])).toBe("sol");
  });

  it("retorna undefined cuando falta el valor o está vacío", () => {
    expect(leerUsuario([])).toBeUndefined();
    expect(leerUsuario(["--usuario"])).toBeUndefined();
    expect(leerUsuario(["--usuario", "   "])).toBeUndefined();
    expect(leerUsuario(["--usuario="])).toBeUndefined();
  });
});
