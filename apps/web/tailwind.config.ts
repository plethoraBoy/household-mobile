import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        surface2: "var(--surface-2)",
        ink: "var(--ink)",
        muted: "var(--muted)",
        line: "var(--line)",
        peach: "var(--peach)",
        lavender: "var(--lavender)",
        periwinkle: "var(--periwinkle)",
        accent: "var(--accent)",
        good: "var(--good)",
        warn: "var(--warn)",
        danger: "var(--danger)",
      },
      boxShadow: {
        soft: "0 8px 30px rgba(50, 35, 20, 0.08)",
        float: "0 12px 40px rgba(50, 35, 20, 0.12)",
      },
      borderRadius: {
        xl2: "1.25rem",
        xl3: "1.75rem",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "Plus Jakarta Sans", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["var(--font-display)", "Instrument Serif", "Georgia", "serif"],
      },
      backgroundImage: {
        "hero-warm": "linear-gradient(135deg, #F6ECE4 0%, #F2DFD3 45%, #EDE7F6 100%)",
      }
    },
  },
  plugins: [],
};
export default config;
