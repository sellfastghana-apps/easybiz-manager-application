/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./*.{js,ts,jsx,tsx}",
        "./components/**/*.{js,ts,jsx,tsx}"
    ],
    theme: {
        extend: {
            colors: {
                'primary': '#2D6A4F', // Rich Green
                'secondary': '#D9534F', // Warm Red-Orange
                'accent': '#FFC72C', // Vibrant Gold
                'background': '#F7F7F7',
                'text-primary': '#1B1B1B',
                'text-secondary': '#4E4E4E',
            }
        },
    },
    plugins: [],
}
