import type { Config } from "tailwindcss";

// Token values mirror docs/wireframes/itinerary-builder.html so the real
// app and the design mockup stay visually consistent.
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  darkMode: ["class"],
  theme: {
    extend: {
      colors: {
        paper: { 0: "#F4F6F5", 1: "#FFFFFF", 2: "#ECF0EE" },
        ink: { 900: "#131C1A", 600: "#4B5A57", 400: "#7C8985" },
        line: { DEFAULT: "#DCE3E0", strong: "#C4CDC9" },
        brand: { DEFAULT: "#145C52", ink: "#0E4A42" },
        accent: { DEFAULT: "#E2762B", ink: "#B85E1E" },
        type: {
          travel: "#3B6FD1",
          meal: "#C98A1B",
          attraction: "#7A4FC4",
          accommodation: "#2F8F5B",
          shopping: "#C24B7C",
          entertainment: "#5B5BD6",
          activity: "#1B8C82",
          note: "#7C8985",
          custom: "#B08B2A",
        },
      },
      fontFamily: {
        ui: ["Segoe UI", "system-ui", "-apple-system", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
        mono: ["Cascadia Code", "SF Mono", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
