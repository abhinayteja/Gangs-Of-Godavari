import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        "river-water": "#2F6B6B",
        "river-water-hover": "#264F4F",
        "dawn-mist": "#F5F1E8",
        "sandstone-ghat": "#C4A484",
        "temple-stone": "#E8DDD0",
        "temple-border": "#D4C5B3",
        "forest-green": "#3A6B4A",
        "forest-dark": "#3A4A3A",
        "terracotta": "#B87A4A",
        "earth-red": "#8B3A3A",
        "ink-text": "#23241F",
        "ink-muted": "#5A584F",
        "accent-gold": "#D4A76A",
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "-apple-system", "sans-serif"],
        serif: ["Georgia", "Cambria", "Times New Roman", "serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
