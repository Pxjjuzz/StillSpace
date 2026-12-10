import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)", surface: "var(--surface)", surface2: "var(--surface2)",
        accent: "var(--accent)", accentSoft: "var(--accent-soft)", warm: "var(--warm)",
        ink: "var(--ink)", muted: "var(--muted)", line: "var(--line)",
        danger: "#B14A3F",
      },
      fontFamily: {
        serif: ["Fraunces", "Georgia", "'Noto Serif', serif"],
        sans: ["Manrope", "Inter", "'Noto Sans Kannada'", "'Noto Sans Tamil'", "'Noto Sans Telugu'", "'Noto Sans Malayalam'", "'Noto Sans Devanagari'", "system-ui", "sans-serif"],
      },
      boxShadow: { soft: "0 8px 32px rgba(37,45,41,0.07)", lift: "0 16px 48px rgba(37,45,41,0.10)" },
      borderRadius: { xl2: "1.25rem" },
    },
  },
  plugins: [],
};
export default config;
