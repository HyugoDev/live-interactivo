import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const puertoWs = env.EMULADOR_PUERTO || env.LIVE_WS_PUERTO || "3001";

  return {
    server: {
      host: "127.0.0.1",
    },
    define: {
      "import.meta.env.VITE_LIVE_WS_PUERTO": JSON.stringify(
        env.VITE_LIVE_WS_PUERTO || puertoWs,
      ),
      "import.meta.env.VITE_LIVE_WS_URL": JSON.stringify(
        env.VITE_LIVE_WS_URL || "",
      ),
    },
  };
});
