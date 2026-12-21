import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        carnival: {
          bg: "#0e0b14",
          panel: "#171222",
          card: "#201930",
          border: "#34284a",
          crimson: "#d9385a",
          gold: "#e8b954",
          eldritch: "#8b5cf6",
          emerald: "#22c55e",
          text: "#f3effa",
          muted: "#a499bd",
        },
      },
      fontFamily: {
        sans: ["Inter", "Segoe UI", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
} satisfies Config;
