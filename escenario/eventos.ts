import { z } from "zod";

const usuario = z.string().trim().min(1).max(64);

export const EventoLiveSchema = z.discriminatedUnion("tipo", [
  z.object({
    tipo: z.literal("entra"),
    usuario,
    avatar: z.string().url().optional(),
  }),
  z.object({
    tipo: z.literal("comentario"),
    usuario,
    texto: z.string().max(500),
  }),
  z.object({
    tipo: z.literal("regalo"),
    usuario,
    regalo: z.string().trim().min(1).max(100),
    cantidad: z.number().int().positive().max(100_000),
  }),
]);

export type EventoLive = z.infer<typeof EventoLiveSchema>;
