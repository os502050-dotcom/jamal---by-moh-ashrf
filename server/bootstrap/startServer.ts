import type { Express } from 'express';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';

export async function startServer(app: Express): Promise<void> {
  const PORT = Number(process.env.PORT || 3000);
  let vite: any = null;

  if (process.env.NODE_ENV !== 'production') {
    vite = await createViteServer({
      configFile: path.join(process.cwd(), 'vite.config.ts'),
      root: process.cwd(),
      esbuild: {
        target: 'esnext'
      },
      optimizeDeps: {
        esbuildOptions: {
          target: 'esnext'
        }
      },
      server: {
        host: '0.0.0.0',
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : {
          protocol: 'ws',
          host: 'localhost',
          clientPort: 3000,
          timeout: 120000,
          overlay: false
        },
        watch: {
          usePolling: true,
          interval: 2000,
          ignored: ['**/node_modules/**', '**/dist/**', '**/.git/**']
        }
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.info(`Server running on http://0.0.0.0:${PORT}`);
  });

  if (vite && server && typeof server.on === 'function') {
    server.on('upgrade', (req, socket, head) => {
      try {
        const wsServer = vite.ws?.wsServer?.server || vite.ws?.server;
        if (wsServer && typeof wsServer.emit === 'function') {
          wsServer.emit('upgrade', req, socket, head);
        }
      } catch (upgradeError) {
        console.warn('Failed to forward WebSocket upgrade to Vite:', upgradeError);
      }
    });
  }
}
