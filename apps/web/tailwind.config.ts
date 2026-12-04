import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        ink: '#000000',
        charcoal: '#0a0a0a',
        panel: '#111111',
        panel2: '#161616',
        gold: '#D4AF37',
        'gold-soft': '#E6C96A',
        silver: '#B8B8B8',
        'silver-soft': '#D6D6D6',
        bone: '#F5F1E8',
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        display: ['var(--font-playfair)', 'Georgia', 'serif'],
      },
      boxShadow: {
        glow: '0 0 60px -20px rgba(212,175,55,0.35)',
        card: '0 10px 40px -20px rgba(0,0,0,0.6)',
      },
      backgroundImage: {
        'gold-line': 'linear-gradient(90deg, transparent, #D4AF37, transparent)',
        'hero-radial': 'radial-gradient(60% 50% at 50% 0%, rgba(212,175,55,0.18), transparent 70%)',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        fadeUp: 'fadeUp 0.7s ease-out both',
        shimmer: 'shimmer 3s linear infinite',
      },
    },
  },
  plugins: [],
};
export default config;