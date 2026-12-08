import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default [
  { ignores: ["dist/**", "node_modules/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: [
      "**/*.js",
      "1-live-real/**/*.ts",
      "2-emulador-de-live/**/*.ts",
      "scripts/**/*.ts",
      "vite.config.ts",
    ],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: ["escenario/**/*.ts"],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
  },
];
