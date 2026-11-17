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
        cricket: {
          green: "#15803d",
          pitch: "#ca8a04",
          dark: "#0f172a",
          card: "#1e293b",
        }
      },
    },
  },
  plugins: [],
};
export default config;
