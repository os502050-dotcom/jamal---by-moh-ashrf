/**
 * Vercel serverless entry point.
 *
 * Vercel does not run a long-lived process: it imports this module and calls the
 * exported handler per request. server.ts therefore skips app.listen() when
 * VERCEL is set and exports the configured Express app instead, which is a valid
 * Node request handler on its own.
 *
 * Static assets and the SPA fallback are served by Vercel from the build output,
 * so nothing here touches dist/.
 */
import app from '../server';

export default app;
