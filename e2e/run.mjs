// Usage: npm run build && npm run e2e   (writes e2e/results/*.json and screenshots)
import { startServer } from './server.mjs';
import { runUi } from './ui.e2e.mjs';
import { runPerf } from './perf.e2e.mjs';

const outDir = new URL('./results/', import.meta.url).pathname;
const which = process.argv[2] ?? 'all';
const server = await startServer();
let ok = true;
try {
  if (which === 'all' || which === 'ui') ok = (await runUi(server.url, outDir)) && ok;
  if (which === 'all' || which === 'perf') await runPerf(server.url, outDir);
} finally {
  server.stop();
}
process.exit(ok ? 0 : 1);
