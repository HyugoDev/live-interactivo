export function leerUsuario(argumentos: string[]): string | undefined {
  for (let i = 0; i < argumentos.length; i += 1) {
    const argumento = argumentos[i];
    if (argumento === "--usuario") {
      return argumentos[i + 1]?.trim() || undefined;
    }
    if (argumento.startsWith("--usuario=")) {
      return argumento.slice("--usuario=".length).trim() || undefined;
    }
  }
  return undefined;
}
