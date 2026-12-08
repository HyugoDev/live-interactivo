import concurrently from "concurrently";
import { leerUsuario } from "../1-live-real/usuario.ts";

const argumentos = process.argv.slice(2);
const usuario = leerUsuario(argumentos);
if (usuario) {
  process.env.TIKTOK_USER = usuario;
}

const ejecucion = concurrently(
  [
    { command: "pnpm exec tsx 1-live-real/index.ts", name: "LIVE" },
    { command: "pnpm exec vite", name: "VITE" },
  ],
  {
    cwd: process.cwd(),
    killOthersOn: "failure",
    prefixColors: ["red", "cyan"],
  },
);

void ejecucion.result
  .then((cierres) => {
    if (cierres.some((cierre) => cierre.exitCode !== 0)) {
      process.exitCode = 1;
    }
  })
  .catch((error: unknown) => {
    console.error("Falló el proceso de desarrollo del live.", error);
    process.exitCode = 1;
  });
