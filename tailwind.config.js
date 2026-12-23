/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        obsidian: {
          950: '#04070D',
          900: '#070C16',
          850: '#0B1220',
          800: '#0F172A',
          700: '#162238',
        },
        cyber: {
          cyan: '#00E5FF',
          teal: '#14B8A6',
          emerald: '#10B981',
          amber: '#F59E0B',
          rose: '#F43F5E',
        },
      },
      boxShadow: {
        glow: '0 0 30px -8px rgba(0, 229, 255, 0.35)',
        'glow-sm': '0 0 18px -6px rgba(0, 229, 255, 0.28)',
        'glow-danger': '0 0 28px -8px rgba(244, 63, 94, 0.42)',
        'glow-emerald': '0 0 24px -8px rgba(16, 185, 129, 0.35)',
      },
      animation: {
        'scan-line': 'scanLine 6s linear infinite',
        'pulse-slow': 'pulse 3.5s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        float: 'floatY 6s ease-in-out infinite',
      },
      keyframes: {
        scanLine: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(1000%)' },
        },
        floatY: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
      },
    },
  },
  plugins: [],
};
