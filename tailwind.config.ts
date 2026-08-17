import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        base: "rgb(22, 24, 28)",
        panel: "rgb(30, 33, 38)",
        edge: "rgb(48, 52, 60)",
        accent: "rgb(94, 156, 255)",
      },
    },
  },
  plugins: [],
};

export default config;
