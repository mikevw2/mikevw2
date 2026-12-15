import { loadConfig } from './config.js';
import { openStore } from './store.js';
import { scan } from './scanner.js';
import { startServer } from './server.js';
import { ebaySource } from './sources/ebay.js';
import { demoSource } from './sources/demo.js';

const config = loadConfig();
const store = openStore(config.env.dataDir);
const source = config.demo ? demoSource() : ebaySource(config.env);

console.log(`flipbot starting | config: ${config._file} | source: ${source.name}` +
  (config.demo ? ' (DEMO MODE: fake listings. Set EBAY_CLIENT_ID and EBAY_CLIENT_SECRET for real ones.)' : ''));

if (process.argv.includes('--scan-once')) {
  await scan({ config, store, source });
  process.exit(0);
}

startServer({ config, store, source });
const run = () => scan({ config, store, source }).catch((e) => console.error('[scan] failed:', e.message));
run();
setInterval(run, Math.max(5, config.scanEveryMinutes) * 60_000);
