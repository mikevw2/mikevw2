import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadConfig() {
  const file = fs.existsSync(path.join(ROOT, 'config.json'))
    ? path.join(ROOT, 'config.json')
    : path.join(ROOT, 'config.example.json');
  const config = JSON.parse(fs.readFileSync(file, 'utf8'));
  config._file = path.basename(file);
  config.env = {
    ebayClientId: process.env.EBAY_CLIENT_ID || '',
    ebayClientSecret: process.env.EBAY_CLIENT_SECRET || '',
    alertWebhookUrl: process.env.ALERT_WEBHOOK_URL || '',
    ntfyUrl: process.env.NTFY_URL || '',
    dashboardPassword: process.env.DASHBOARD_PASSWORD || '',
    port: Number(process.env.PORT || 3000),
    dataDir: process.env.DATA_DIR || path.join(ROOT, 'data'),
  };
  config.demo = !(config.env.ebayClientId && config.env.ebayClientSecret);
  return config;
}

export { ROOT };
