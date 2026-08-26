import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

import { VitePWA } from 'vite-plugin-pwa';

const developmentRuntimeCleanup = {
  name: 'development-runtime-cleanup',
  apply: 'serve' as const,
  configureServer(server: {middlewares: {use: (handler: (request: {url?: string}, response: {statusCode: number; setHeader: (name: string, value: string) => void; end: (body: string) => void}, next: () => void) => void) => void}}) {
    server.middlewares.use((request, response, next) => {
      if (request.url !== '/@jamal/development-runtime-cleanup.js') {
        next();
        return;
      }

      response.statusCode = 200;
      response.setHeader('Content-Type', 'text/javascript; charset=utf-8');
      response.setHeader('Cache-Control', 'no-store');
      response.end(`
const cleanupVersion = 'react-runtime-v1';
const cleanupKey = 'jamal-development-runtime-cleanup';

if ('serviceWorker' in navigator && sessionStorage.getItem(cleanupKey) !== cleanupVersion) {
  const registrations = await navigator.serviceWorker.getRegistrations();
  const cacheKeys = 'caches' in globalThis ? await caches.keys() : [];
  const hadStaleRuntime = registrations.length > 0 || cacheKeys.length > 0;

  await Promise.all(registrations.map((registration) => registration.unregister()));
  await Promise.all(cacheKeys.map((cacheKey) => caches.delete(cacheKey)));
  sessionStorage.setItem(cleanupKey, cleanupVersion);

  if (hadStaleRuntime) {
    location.reload();
  }
}
`);
    });
  },
  transformIndexHtml() {
    return [{
      tag: 'script',
      attrs: {type: 'module', src: '/@jamal/development-runtime-cleanup.js'},
      injectTo: 'head-prepend' as const,
    }];
  },
};

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  const dashboardPreview = env.VITE_DASHBOARD_PREVIEW === 'true';
  return {
    base: mode === 'production' ? './' : '/',
    plugins: [
      developmentRuntimeCleanup,
      dashboardPreview && {
        name: 'dashboard-preview-session-cookie',
        configureServer(server) {
          server.middlewares.use((request, response, next) => {
            const acceptsHtml = request.headers.accept?.includes('text/html');
            if (acceptsHtml) {
              response.setHeader('Set-Cookie', 'jamal_csrf=dashboard-preview; Path=/; SameSite=Lax');
            }
            next();
          });
        },
      },
      react(), 
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        // Keep the production CSP free of inline scripts. Vite emits an external
        // registration asset instead of injecting Service Worker code in HTML.
        injectRegister: 'script-defer',
        // Keep the virtual:pwa-register/react module resolvable in development
        // without installing a development Service Worker. Production PWA
        // generation and registration remain unchanged.
        devOptions: {
          enabled: false,
        },
        includeAssets: ['icon.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon.ico', 'branding/logo-main.png', 'branding/logo-white.png', 'branding/logo-icon.png', 'branding/logo-login.png', 'branding/logo-print.png', 'branding/favicon.ico'],
        manifest: {
          id: '/',
          name: "مؤسسة جمال الخير للتنمية المستدامة والتكافل الاجتماعي",
          short_name: "Jamal Al-Khair Foundation",
          description: "نظام شامل لإدارة التنمية المستدامة والتكافل الاجتماعي",
          theme_color: '#0F6A35',
          background_color: '#F8F8F8',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          icons: [
            {
              src: 'icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any'
            },
            {
              src: 'icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable'
            }
          ]
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024 // 10MB
        }
      })
    ],
    resolve: {
      // Keep development dependency pre-bundling on the same React instance as
      // application modules; otherwise preview restarts can produce invalid hooks.
      dedupe: ['react', 'react-dom'],
      alias: [
        {
          find: '@',
          replacement: path.resolve(__dirname, '.')
        },
        {
          find: '@shared',
          replacement: path.resolve(__dirname, 'shared')
        }
      ]
    },
    esbuild: {
      target: 'esnext',
    },
    optimizeDeps: {
      esbuildOptions: {
        target: 'esnext',
      },
    },
    build: {
      target: 'esnext',
      sourcemap: mode === 'development',
      chunkSizeWarningLimit: 1200,
      cssCodeSplit: true,
      minify: 'esbuild',
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;

            if (id.includes('firebase')) {
              return 'vendor-firebase';
            }
            if (/[/\\]node_modules[/\\]react[/\\]/.test(id)) {
              return 'vendor-react';
            }
            if (/[/\\]node_modules[/\\](react-dom|react-router-dom|react-router|scheduler)([/\\]|$)/.test(id)) {
              return 'vendor-react';
            }
            if (id.includes('jspdf') || id.includes('html2canvas')) {
              return 'vendor-pdf';
            }
            if (id.includes('mammoth')) {
              return 'vendor-docx';
            }
            if (id.includes('recharts') || id.includes('d3-')) {
              return 'vendor-charts';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('framer-motion') || /[/\\]motion[/\\]/.test(id)) {
              return 'vendor-animation';
            }
            if (id.includes('date-fns')) {
              return 'vendor-dates';
            }
            return 'vendor-core';
          },
        },
      },
    },
    server: {
      host: '127.0.0.1',
      port: 3000,
      strictPort: true,
      hmr: process.env.DISABLE_HMR === 'true' ? false : { overlay: false },
      proxy: {
        // server.ts serves /api/admin, /api/ocr, /api/ai-analyze and the mail
        // routes. Without this the dev server answered those calls with its own
        // 404 and the admin actions that depend on them — approving a user,
        // saving authorisation changes — silently did nothing.
        '/api': {
          target: env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:4100',
          changeOrigin: false,
        },
      },
      watch: {
        usePolling: true,
        interval: 2000,  // stable poll interval to prevent CPU spikes and reload storms
        ignored: ['**/node_modules/**', '**/dist/**', '**/.git/**']
      },
    },
  };
});
