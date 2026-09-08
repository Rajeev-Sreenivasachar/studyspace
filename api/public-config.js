export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
  const url = process.env.SUPABASE_URL || '';
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || '';
  let valid = false;
  try {
    valid = new URL(url).protocol === 'https:' && (key.startsWith('sb_publishable_') || JSON.parse(Buffer.from(key.split('.')[1] || '', 'base64url').toString()).role === 'anon');
  } catch {}
  return res.status(200).json(valid ? { enabled: true, url, publishableKey: key } : { enabled: false });
}
