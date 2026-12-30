// Run by the Vercel cron entries in vercel.json so Supabase's free plan does not
// pause the database for inactivity. Uses the same public key as app.js.
const SB_URL = 'https://eypznikqznggqsydfckn.supabase.co';
const SB_KEY = 'sb_publishable_taExmCOvcNMBZlcBMuRDDQ_GzV7BYq1';
const REQUESTS = 3;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    let lastPing;
    for (let i = 0; i < REQUESTS; i++) {
      const r = await fetch(SB_URL + '/rest/v1/rpc/keep_alive', {
        method: 'POST',
        headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!r.ok) throw new Error('Supabase answered ' + r.status);
      lastPing = await r.json();
    }
    res.status(200).json({ ok: true, lastPing });
  } catch (e) {
    console.error('keepalive failed:', e);
    res.status(500).json({ ok: false });
  }
};
