import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: "rgb(246, 248, 250)",
        panel: "rgb(255, 255, 255)",
        edge: "rgb(226, 230, 236)",
        accent: "rgb(37, 99, 235)",
      },
    },
  },
  plugins: [],
};

export default config;
