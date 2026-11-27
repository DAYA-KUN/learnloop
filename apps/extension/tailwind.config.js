/** @type {import('tailwindcss').Config} */
export default {
  content: ["./popup.html", "./sidepanel.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        indigo: {
          50: "#EEF2FF",
          600: "#4F46E5",
          700: "#4338CA",
        },
      },
    },
  },
  plugins: [],
};
