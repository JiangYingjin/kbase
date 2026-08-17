import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        base: "rgb(250, 251, 252)",
        panel: "rgb(255, 255, 255)",
        edge: "rgb(220, 224, 230)",
        accent: "rgb(37, 99, 235)",
      },
    },
  },
  plugins: [],
};

export default config;
