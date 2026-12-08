import { describe, expect, it, vi } from "vitest";
import type { Texture } from "pixi.js";
import { CacheAvatares } from "./avatares.ts";

describe("CacheAvatares", () => {
  it("descarga inmediatamente un avatar cuando se libera y ya no está en el roster", async () => {
    const descargados: string[] = [];
    const cache = new CacheAvatares({
      cargar: vi.fn(async () => ({}) as Texture),
      descargar: vi.fn(async (url) => {
        descargados.push(url);
      }),
    });

    const textura = await cache.cargar(
      "https://example.com/a.png",
      10,
      () => true,
      () => true,
    );
    expect(textura).toBeDefined();
    expect(cache.cantidad).toBe(1);

    cache.liberar("https://example.com/a.png", 15, () => false);
    expect(descargados).toEqual(["https://example.com/a.png"]);
    expect(cache.cantidad).toBe(0);
  });

  it("evicta avatares sin usos activos tras vencer el TTL aunque sigan en el roster", async () => {
    const descargados: string[] = [];
    const cache = new CacheAvatares(
      {
        cargar: vi.fn(async () => ({}) as Texture),
        descargar: vi.fn(async (url) => {
          descargados.push(url);
        }),
      },
      30,
      10,
    );

    await cache.cargar(
      "https://example.com/a.png",
      0,
      () => true,
      () => true,
    );
    cache.liberar("https://example.com/a.png", 5, () => true);

    cache.limpiarInactivos(20, () => true);
    expect(descargados).toEqual([]);

    cache.limpiarInactivos(35, () => true);
    expect(descargados).toEqual(["https://example.com/a.png"]);
    expect(cache.cantidad).toBe(0);
  });

  it("descarga al resolver si la célula murió antes de terminar la carga", async () => {
    const descargados: string[] = [];
    const cache = new CacheAvatares({
      cargar: vi.fn(async () => ({}) as Texture),
      descargar: vi.fn(async (url) => {
        descargados.push(url);
      }),
    });

    const textura = await cache.cargar(
      "https://example.com/b.png",
      0,
      () => false,
      () => false,
    );
    expect(textura).toBeUndefined();
    expect(descargados).toEqual(["https://example.com/b.png"]);
    expect(cache.cantidad).toBe(0);
  });

  it("descarga todas las entradas restantes al destruir el caché", async () => {
    const descargados: string[] = [];
    const cache = new CacheAvatares({
      cargar: vi.fn(async () => ({}) as Texture),
      descargar: vi.fn(async (url) => {
        descargados.push(url);
      }),
    });

    await cache.cargar(
      "https://example.com/c.png",
      0,
      () => true,
      () => true,
    );
    cache.destruir();
    expect(descargados).toEqual(["https://example.com/c.png"]);
    expect(cache.cantidad).toBe(0);
  });
});
