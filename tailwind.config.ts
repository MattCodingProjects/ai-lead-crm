import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        "navy-900": "var(--navy-900)",
        "navy-700": "var(--navy-700)",
        "navy-600": "var(--navy-600)",
        "blue-600": "var(--blue-600)",
        "blue-500": "var(--blue-500)",
        "bar-100": "var(--bar-100)",
        "bar-050": "var(--bar-050)",
        page: "var(--page)",
        ink: "var(--ink)",
        border: "var(--border)",
        good: "var(--good)",
        warn: "var(--warn)",
        bad: "var(--bad)",
        meta: "var(--meta)",
        wa: "var(--wa)",
      },
      fontFamily: {
        serif: ["var(--font-serif)"],
        sans: ["var(--font-sans)"],
        mono: ["var(--font-mono)"],
      },
    },
  },
  plugins: [],
};

export default config;
