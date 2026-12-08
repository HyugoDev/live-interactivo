# Live Interactivo — Juegos en tiempo real para TikTok LIVE

> Juegos verticales (`540×960`) construidos con **TypeScript**, **PixiJS v8** y **Vite** para capturar en OBS como _Browser Source_ y reaccionar en vivo a entradas, comentarios y regalos de TikTok LIVE.

![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white)
![PixiJS](https://img.shields.io/badge/PixiJS-v8.23-E72264?style=flat-square)
![Vite](https://img.shields.io/badge/Vite-8.4-646CFF?style=flat-square&logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-16_tests-6E9F18?style=flat-square&logo=vitest&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-v4_Contract-3068B7?style=flat-square)

---

## Arquitectura

Todo juego está desacoplado de TikTok mediante un contrato único validado con Zod ([`EventoLiveSchema`](escenario/eventos.ts)). Tanto el conector real como el emulador local publican exactamente el mismo formato por WebSocket (`ws://127.0.0.1:3001`):

```mermaid
flowchart LR
    TT["TikTok LIVE\n(MEMBER · CHAT · GIFT)"] -->|"tiktok-live-connector"| LIVE["1-live-real/index.ts\nPuente Node + reconexión"]
    EMU["2-emulador-de-live/index.ts\nEventos simulados"] -->|"ws://127.0.0.1:3001"| MOTOR
    LIVE -->|"ws://localhost:3001"| MOTOR["escenario/motor.ts\nMotor PixiJS 540×960\n+ validación Zod"]
    KEYS["Teclado local\n(J · R · G)"] --> MOTOR
    MOTOR -->|"EventoLive"| REG["escenario/juegos/index.ts\nSelector ?juego=<nombre>"]
    REG --> JUEGO["escenario/juegos/circulos/\nRender · Reglas · IA"]
```

### Contrato de eventos (`EventoLive`)

| Tipo         | Campos                          | Origen en TikTok LIVE | Regla general                                             |
| :----------- | :------------------------------ | :-------------------- | :-------------------------------------------------------- |
| `entra`      | `usuario`, `avatar?`            | `WebcastEvent.MEMBER` | Crea participante persistente (máx. 30, sin duplicados).  |
| `comentario` | `usuario`, `texto`              | `WebcastEvent.CHAT`   | Se sanea y muestra en el chat; nunca ejecuta órdenes.     |
| `regalo`     | `usuario`, `regalo`, `cantidad` | `WebcastEvent.GIFT`   | Dispara efectos en la partida según el nombre del regalo. |

---

## Estructura del proyecto

```text
live-interactivo/
├─ 1-live-real/
│  └─ index.ts                  # Conector TikTok LIVE → WebSocket (reconexión automática)
├─ 2-emulador-de-live/
│  └─ index.ts                  # Emulador local de entradas, chat y regalos
├─ escenario/
│  ├─ eventos.ts                # Esquema Zod y tipo EventoLive
│  ├─ eventos.test.ts           # Pruebas del contrato de eventos
│  ├─ main.ts                   # Punto de entrada del navegador (?juego=circulos)
│  ├─ motor.ts                  # Loop PixiJS v8 (540×960), WebSocket y atajos de prueba
│  ├─ style.css                 # Ajuste vertical 9:16 centrado para OBS
│  └─ juegos/
│     ├─ index.ts               # Registro de juegos disponibles
│     ├─ tipos.ts               # Interfaz Juego
│     └─ circulos/              # Juego principal: Agar FFA autónomo
│        ├─ estado.ts           # Reglas puras (masa, absorción, clasificación, rondas)
│        ├─ estado.test.ts      # Pruebas unitarias de reglas
│        ├─ ia.ts               # IA por campos de fuerza y grilla espacial (GrillaComida)
│        ├─ ia.test.ts          # Pruebas unitarias de comportamiento de la IA
│        └─ index.ts            # Escena PixiJS, radar, Top 10, guía, chat y efectos GSAP
├─ guia/
│  └─ pedidos.md                # Convenciones para diseñar e implementar juegos nuevos
├─ scripts/
│  └─ dev-live.ts               # Arranque conjunto de conector LIVE + Vite
├─ .env.example                 # Plantilla de variables de entorno
├─ AGENTS.md                    # Reglas técnicas del repositorio
└─ index.html                   # Documento HTML base
```

---

## Inicio rápido

### 1. Requisitos e instalación

- **Node.js** 20+ y **pnpm**

```bash
pnpm install
```

### 2. Probar sin estar en vivo (Emulador)

Levanta el emulador WebSocket en `127.0.0.1:3001` y el servidor Vite en `127.0.0.1:5173`:

```bash
pnpm dev:emulador
```

Abre en el navegador o en OBS:

```text
http://127.0.0.1:5173/?juego=circulos
```

#### Atajos de prueba con teclado

| Tecla | Acción simulada                                         |
| :---: | :------------------------------------------------------ |
|  `J`  | Entra un nuevo participante (`Teclado1`, `Teclado2`, …) |
|  `R`  | Envía un regalo `rose` al último participante activo    |
|  `G`  | Envía un regalo `galaxy` al último participante activo  |

### 3. Conectar a un TikTok LIVE real

Puedes pasar el usuario por argumento:

```bash
pnpm dev:live -- --usuario nombre_del_live
```

O crear un archivo `.env` a partir de [`.env.example`](.env.example):

```env
TIKTOK_USER=usuario_del_live
LIVE_WS_PUERTO=3001
```

Y ejecutar:

```bash
pnpm dev:live
```

### 4. Configurar en OBS Studio

1. Agrega una fuente **Navegador (Browser Source)**.
2. URL: `http://127.0.0.1:5173/?juego=circulos`
3. Ancho: `540` · Alto: `960` · FPS: `60`.

---

## Juego incluido: Agar FFA autónomo (`circulos`)

Cada espectador que entra recibe una célula controlada por IA autónoma en una arena cuadrada de `1800×1800` con `520` pellets y `14` virus verdes:

| Mecánica / Evento                         | Comportamiento implementado                                                                                                                                                                                                                         |
| :---------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Entrar al LIVE**                        | Crea una célula de masa `10` (hasta 30 participantes activos, con avatar si está disponible).                                                                                                                                                       |
| **IA autónoma**                           | Evade múltiples depredadores, se desliza por paredes para evitar esquinas, esquiva virus si es grande (`≥ 400`), se oculta bajo virus si es pequeña bajo amenaza, caza con predicción de intercepción y busca racimos de comida vía `GrillaComida`. |
| **Absorción**                             | Requiere `≥ 1.25×` la masa de la presa y cubrir su centro; la víctima reaparece tras `1.2 s` con masa `10`.                                                                                                                                         |
| **Virus verdes**                          | Dividen células de masa `≥ 400` en hasta `8` fragmentos (máx. `16` por jugador); los fragmentos se reagrupan y fusionan automáticamente tras el enfriamiento.                                                                                       |
| **Regalo Rosa** (`rose` / `rosa`)         | Otorga un impulso de velocidad (`1.55×` durante `2 s+`) hacia la presa viable más cercana y enfoca la cámara `5 s`.                                                                                                                                 |
| **Regalo Galaxia** (`galaxy` / `galaxia`) | Dispersa `36` pellets alrededor de la célula (rebotando dentro del mapa) con doble onda expansiva y enfoca la cámara.                                                                                                                               |
| **Comentarios**                           | Se sanean (máx. `160` caracteres, truncado visual a `58`) y se muestran en el chat de la arena sin ejecutar comandos.                                                                                                                               |
| **Ronda y ganador**                       | Rondas de `3 minutos` (`180 s`), pérdida pasiva de `0.2 %/s`, podio Top 10 en tiempo real, anuncio de ganador durante `4 s` y reinicio conservando a los participantes.                                                                             |

---

## Scripts disponibles

| Comando             | Descripción                                                         |
| :------------------ | :------------------------------------------------------------------ |
| `pnpm dev`          | Inicia únicamente el servidor Vite de frontend.                     |
| `pnpm dev:emulador` | Inicia en paralelo el emulador WebSocket y Vite.                    |
| `pnpm dev:live`     | Inicia el conector real de TikTok LIVE y Vite (`--usuario <live>`). |
| `pnpm typecheck`    | Verifica tipos con `tsc --noEmit`.                                  |
| `pnpm test`         | Ejecuta la suite de pruebas unitarias con Vitest.                   |
| `pnpm lint`         | Ejecuta ESLint y verifica formato con Prettier.                     |
| `pnpm build`        | Compila la aplicación de producción en `dist/`.                     |

---

## Cómo agregar un nuevo juego

1. Lee [`AGENTS.md`](AGENTS.md) y [`guia/pedidos.md`](guia/pedidos.md).
2. Crea una carpeta en `escenario/juegos/<nombre>/` con un `index.ts` que implemente la interfaz [`Juego`](escenario/juegos/tipos.ts) (`nombre`, `iniciar`, `alEvento`, `actualizar`).
3. Registra la fábrica en [`escenario/juegos/index.ts`](escenario/juegos/index.ts).
4. Pruébalo con `pnpm dev:emulador` en `http://127.0.0.1:5173/?juego=<nombre>`.
5. Valida antes de terminar con `pnpm typecheck && pnpm test && pnpm lint && pnpm build`.
