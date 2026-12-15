/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        navy: {
          DEFAULT: '#111827',
          secondary: '#1E293B',
        },
        accent: {
          DEFAULT: '#4F46E5',
          soft: '#EEF2FF',
          hover: '#4338CA',
        },
        surface: '#F8FAFC',
        ink: {
          DEFAULT: '#0F172A',
          muted: '#64748B',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 12px rgba(15, 23, 42, 0.03)',
        modal: '0 20px 50px rgba(15, 23, 42, 0.16)',
      },
    },
  },
  plugins: [],
};
