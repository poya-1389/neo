const c = (n) => `rgb(var(--${n}) / <alpha-value>)`
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: c('bg'), bg2: c('bg2'), card: c('card'), elev: c('elev'), line: c('border'),
        ink: c('text'), muted: c('muted'), mint: c('mint'), accent: c('accent'), accent2: c('accent2'),
        deep: c('deep'), indigo: c('indigo'), indigod: c('indigo-deep'), err: c('err'), ok: c('ok')
      },
      fontFamily: { mono: ['"DM Mono"', 'ui-monospace', 'monospace'] },
      boxShadow: { glow: '0 0 0 1px rgb(var(--accent) / .5), 0 0 28px -4px rgb(var(--accent) / .35)' }
    }
  },
  plugins: []
}
