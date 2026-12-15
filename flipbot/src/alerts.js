// Optional phone/chat alerts. Set either (or both) in the environment:
//   NTFY_URL=https://ntfy.sh/your-secret-topic   (free phone push app "ntfy")
//   ALERT_WEBHOOK_URL=https://discord.com/api/webhooks/...   (Discord or Slack-compatible)

export async function sendAlert(env, deal) {
  const e = deal.estimate;
  const text =
    `DEAL: ${deal.title}\n` +
    `Buy $${e.cost} -> resell ~$${e.resalePrice} -> profit ~$${e.profit} (${e.marginPct}%)\n` +
    (deal.affordable ? '' : `Warning: ${deal.affordReasons.join('; ')}\n`) +
    (deal.url?.startsWith('http') ? deal.url : '');
  console.log('\n' + text + '\n');

  const jobs = [];
  if (env.ntfyUrl) {
    jobs.push(fetch(env.ntfyUrl, {
      method: 'POST', body: text,
      headers: { Title: `Flip: +$${e.profit}`, Tags: 'moneybag', ...(deal.url?.startsWith('http') ? { Click: deal.url } : {}) },
    }));
  }
  if (env.alertWebhookUrl) {
    jobs.push(fetch(env.alertWebhookUrl, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: text, text }),
    }));
  }
  const results = await Promise.allSettled(jobs);
  for (const r of results) if (r.status === 'rejected') console.error('Alert failed:', r.reason?.message);
}
