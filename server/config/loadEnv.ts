import dotenv from 'dotenv';
import path from 'path';

function resolveProjectRoot(): string {
  // Bundled dist/server.cjs: __dirname is dist/, project root is one level up.
  if (typeof __dirname !== 'undefined') {
    return path.resolve(__dirname, '..');
  }
  // tsx dev: npm run dev runs from project root.
  return process.cwd();
}

const rootDir = resolveProjectRoot();
const nodeEnv = process.env.NODE_ENV || 'development';

dotenv.config({ path: path.join(rootDir, '.env') });

if (nodeEnv === 'production') {
  dotenv.config({ path: path.join(rootDir, '.env.production'), override: true });
}
