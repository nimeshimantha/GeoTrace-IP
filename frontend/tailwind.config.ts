import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        cyber: {
          bg: "#05090e",
          surface: "#0b121b",
          card: "#0f1722",
          border: "#1e293b",
          accent: "#10b981",
          accentGlow: "#34d399",
        },
      },
      boxShadow: {
        emeraldGlow: "0 0 24px -6px rgba(16, 185, 129, 0.35)",
      },
    },
  },
  plugins: [],
};

export default config;
