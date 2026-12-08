# Cómo traducir pedidos a juegos

Los juegos viven en `escenario/juegos/<nombre>/` y exportan una implementación
de `Juego`. Cada uno recibe el contrato común de `escenario/eventos.ts`; nunca
se conecta directamente con TikTok.

## Juego de referencia: Agar FFA autónomo

Cada participante controla una célula por medio de una IA; nadie usa el ratón.
La cámara sigue al líder de masa y aleja el zoom al crecer. El mapa es cuadrado,
tiene paredes y cuadrícula, y los pellets se reponen para mantener una densidad
constante.

- Al entrar, crear una célula de masa 10 con nombre y avatar. Ignorar entradas
  repetidas y limitar el roster a 30 personas.
- La IA busca pellets, huye de las células que pueden comerla y persigue presas
  viables. Una célula va más lenta cuanto más masa acumula.
- Los pellets aportan masa. Cada célula pierde 0,2 % de masa por segundo, sin
  bajar de 10, y tiene un tope de 5000.
- Para devorar, el depredador necesita 1,25 veces la masa de la presa y debe
  cubrir el centro de esta. Transfiere toda la masa hasta el tope; el
  participante eliminado reaparece con una célula de masa 10.
- Cada usuario puede tener hasta 16 fragmentos. Los virus verdes dividen a las
  células grandes; las pequeñas pueden ocultarse bajo ellos. Los fragmentos se
  fusionan automáticamente tras un tiempo.
- Rosa → impulso hacia la presa viable más cercana. Galaxia → ola visible que
  dispersa pellets por el mapa. Los regalos desconocidos se anuncian sin efecto.
- Los comentarios se limpian y aparecen en el chat; no activan comandos ni
  cambian la partida.
- La ronda dura 3 minutos por defecto. Gana quien acumule más masa total; mostrar
  el top 10 y anunciar al ganador antes de reiniciar con el roster actual.

## Reglas generales

- Una entrada crea una entidad por usuario. Ignorar duplicados y limitar la
  población en pantalla a 30.
- Los comentarios se tratan como texto no confiable: limitar su longitud,
  mostrarlos como texto y no interpretarlos como instrucciones.
- Mapear regalos conocidos por nombre y dar a los desconocidos una respuesta
  visible que no cambie las reglas del juego.
- Mantener la ronda activa: anunciar al ganador y reiniciarla automáticamente.
- Separar las reglas de juego de la conexión de red para que se puedan probar
  sin TikTok ni navegador.
- El emulador y el conector real publican el mismo `EventoLive` validado con
  Zod.

## Verificación

Usar `pnpm dev:emulador` para desarrollar con eventos falsos y las teclas que
documente cada juego. Al conectarse, el emulador envía también las entradas ya
generadas para que la partida empiece con los participantes existentes. Antes
de entregar, ejecutar `pnpm typecheck`, `pnpm build`, `pnpm test` y `pnpm lint`.

## Arranque del juego

1. Instalar dependencias con `pnpm install`.
2. Ejecutar `pnpm dev:emulador` y abrir `http://localhost:5173/?juego=circulos`.
3. Presionar J para simular una entrada, R para una rosa y G para una galaxia.
4. Para conectarse a un live, ejecutar
   `pnpm dev:live -- --usuario nombre_del_live`.
   También se puede copiar `.env.example` a `.env` y definir `TIKTOK_USER`.

Las entradas crean células autónomas. Los comentarios solo se agregan al chat;
la rosa acelera a su emisor hacia una presa y la galaxia dispersa pellets. Las
teclas de prueba simulan eventos y nunca sirven para dirigir células.
