import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const BRAND = '#0f766e'
const CANVAS = '#f7f8f7' // --color-canvas in index.css

const pwa = VitePWA({
  // The app asks before switching to a new version (see PwaUpdater) and
  // registers the service worker itself via virtual:pwa-register/react.
  registerType: 'prompt',
  injectRegister: false,
  includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png'],
  manifest: {
    id: '/',
    name: 'Foundly — Lost & Found',
    short_name: 'Foundly',
    description:
      'Report lost items, browse things people have found, and get your belongings back.',
    lang: 'en',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    theme_color: BRAND,
    background_color: CANVAS,
    categories: ['lifestyle', 'utilities'],
    icons: [
      { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
      { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      {
        src: 'maskable-icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Browse found items',
        url: '/',
        icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }],
      },
      {
        name: 'Report a lost item',
        url: '/reports/new',
        icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }],
      },
      {
        name: 'My lost items',
        url: '/reports',
        icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }],
      },
    ],
  },
  workbox: {
    // App shell: every built file, so all pages (including lazy ones) open
    // offline once the app has been loaded.
    globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
    navigateFallback: 'index.html',
    navigateFallbackDenylist: [/^\/api\//],
    cleanupOutdatedCaches: true,
    runtimeCaching: [
      {
        // Public found-item data (list and details), network first so it's
        // fresh online and the last copy is shown offline. Private endpoints
        // (/me, claims, reports, /items/mine) are never cached.
        urlPattern: ({ url, request }) =>
          request.method === 'GET' &&
          /\/api\/v1\/items(\/\d+)?$/.test(url.pathname),
        handler: 'NetworkFirst',
        options: {
          cacheName: 'foundly-items',
          networkTimeoutSeconds: 4,
          expiration: { maxEntries: 150, maxAgeSeconds: 7 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [200] },
        },
      },
      {
        // Item photos (often on other hosts): cache first, they rarely change.
        urlPattern: ({ request }) => request.destination === 'image',
        handler: 'CacheFirst',
        options: {
          cacheName: 'foundly-images',
          expiration: { maxEntries: 200, maxAgeSeconds: 30 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
    ],
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), pwa],
  resolve: {
    alias: { '@': new URL('./src', import.meta.url).pathname },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'],
    setupFiles: ['src/test/setup.js'],
    env: { VITE_API_URL: 'http://localhost/api/v1' },
    alias: {
      'virtual:pwa-register/react': new URL(
        './src/test/pwaRegisterStub.js',
        import.meta.url,
      ).pathname,
    },
    clearMocks: true,
    restoreMocks: true,
  },
})
