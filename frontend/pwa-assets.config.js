import {
  defineConfig,
  minimal2023Preset as preset,
} from '@vite-pwa/assets-generator/config'

// Generates the PWA icons in public/ from the logo: `pnpm generate-pwa-assets`.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...preset,
    // Fill with the brand colour: Android and iOS crop these to their own
    // shape, so any other background would show as a frame.
    maskable: { ...preset.maskable, resizeOptions: { background: '#0f766e' } },
    apple: { ...preset.apple, resizeOptions: { background: '#0f766e' } },
  },
  images: ['public/favicon.svg'],
})
