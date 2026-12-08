# AGENTS.md — Juegos interactivos para TikTok LIVE

Guía para cualquier agente (o persona) que cree o modifique juegos en este repo.
Un juego reacciona en tiempo real a lo que pasa en un live: entradas, comentarios y regalos.

## Stack
- TypeScript + Vite (HMR, un solo lenguaje para servidor y juego).
- Render: PixiJS v8 (2D). Física: matter-js solo si el juego la necesita; para círculos simples basta lógica propia.
- Conector real: `tiktok-live-connector` (npm) en un proceso Node pequeño que reenvía eventos por WebSocket (`ws`).
- Salida: página web en 540x960 (vertical). Se captura con OBS como "Browser Source".
- Gestor de paquetes: pnpm. Verificar con `pnpm typecheck` y `pnpm build` antes de dar algo por terminado.

## Estructura
```
live-interactivo/
├─ AGENTS.md                    ← este archivo
├─ guia/pedidos.md              ← cómo traducir pedidos ("hacé el juego X") a código
├─ escenario/
│  ├─ motor.ts                  ← loop, canvas y bus de eventos (no tocar sin motivo)
│  └─ juegos/
│     ├─ circulos/              ← Agar FFA autónomo (juego de referencia)
│     └─ carrera/               ← cada persona es un auto
├─ 1-live-real/                 ← servidor Node: TikTok LIVE → WebSocket
└─ 2-emulador-de-live/          ← genera eventos falsos para probar sin estar en vivo
```

## Contrato de eventos (único punto de unión)
Todo juego consume solo estos eventos; nunca habla con TikTok directamente.
```ts
type EventoLive =
  | { tipo: "entra";      usuario: string; avatar?: string }
  | { tipo: "comentario"; usuario: string; texto: string }
  | { tipo: "regalo";     usuario: string; regalo: string; cantidad: number };
```
El emulador y el conector real emiten exactamente este formato. Si un juego funciona con el emulador, funciona en vivo.

## Cómo es un juego
Carpeta en `escenario/juegos/<nombre>/` con `index.ts` que exporta:
```ts
export interface Juego {
  nombre: string;
  iniciar(motor: Motor): void;
  alEvento(e: EventoLive): void;   // reglas de entradas/comentarios/regalos
  actualizar(dt: number): void;    // lógica por frame
}
```
Reglas generales:
- Cada `usuario` identifica a un participante persistente. Ignorar entradas duplicadas; limitar a 30 participantes y 16 células por participante.
- Las células se mueven solas con IA. Los regalos pueden intervenir; los comentarios solo aparecen como texto saneado en el chat y nunca se ejecutan como órdenes.
- El mundo es cuadrado, con paredes, cuadrícula y cámara que sigue al líder y aleja el zoom cuando crece.
- Los pellets reaparecen para mantener una población constante. La masa inicial es 10, se pierde 0,2 % por segundo y cada célula tiene un máximo de 5000.
- Para devorar, la masa debe ser al menos 1,25 veces la de la presa y el depredador debe cubrir su centro. Se transfiere la masa completa, limitada por el máximo; la víctima reaparece con masa inicial.
- Los virus son peligros para células grandes y dividen su masa en fragmentos; las células pequeñas pueden esconderse debajo.
- La ronda dura 3 minutos por defecto; gana la mayor masa total, visible en el top 10. Tras anunciarlo, reiniciar sin vaciar la audiencia.
- Mantener 60 FPS: sin asignaciones por frame en el bucle caliente. Todo texto de interfaz en español.

## Flujo para crear un juego nuevo
1. Leer `guia/pedidos.md` y este archivo.
2. Crear `escenario/juegos/<nombre>/` implementando `Juego`.
3. Registrarlo en `escenario/juegos/index.ts`.
4. Probarlo con el emulador: `pnpm dev:emulador` y abrir `http://localhost:5173/?juego=<nombre>`.
5. Solo cuando funcione con el emulador, probar en vivo: `pnpm dev:live -- --usuario <live>`.
6. `pnpm typecheck && pnpm build`.
7. Dejar en el commit/resumen: qué hace cada evento en ese juego.

## Qué NO hacer
- No hardcodear usuarios, cookies ni claves de TikTok. Usar variables de entorno (`.env`, fuera de git).
- No llamar a TikTok desde el navegador; solo desde `1-live-real/`.
- No modificar el contrato de eventos sin actualizar emulador, conector y todos los juegos.
- No añadir dependencias pesadas sin justificarlo aquí.

## Juego de referencia: Agar FFA autónomo
- Entrada → aparece una célula con nombre/avatar; la IA busca pellets, huye de depredadores y persigue presas.
- Pellets → masa; células grandes pierden masa lentamente.
- Absorción → requiere 25 % más masa y cubrir el centro de la presa; transfiere masa y la víctima reaparece pequeña.
- Virus → una célula grande se divide en fragmentos; los fragmentos se fusionan solos tras un tiempo.
- Rosa → impulso hacia la presa viable más cercana.
- Galaxia → dispersa una ola visible de pellets por el mapa.
- Comentario → solo se muestra en el chat, nunca ejecuta comandos.
- Cámara → sigue al líder y ajusta el zoom a su tamaño.
- Ganador → líder por masa al terminar la ronda de 3 minutos; mostrarlo unos segundos y reiniciar con los participantes actuales.
