// Cloudflare Worker: lets the Froçaí ERP use Claude to read sheet photos without putting your API key in the page.
// Settings (Worker > Settings > Variables):
//   ANTHROPIC_API_KEY  (secret)  your Claude API key
//   FIREBASE_PROJECT   your Firebase project id
//   ALLOWED_ORIGINS    for example: https://app.frocai.com,https://YOURNAME.github.io
//   MODEL              optional, defaults to claude-sonnet-5-5
export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : (allowed[0] || ''),
      'Access-Control-Allow-Headers': 'authorization,content-type',
      'Access-Control-Allow-Methods': 'POST,OPTIONS',
      'Vary': 'Origin'
    };
    const deny = (s, m) => new Response(m, { status: s, headers: cors });
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST' || !allowed.includes(origin)) return deny(403, 'forbidden');

    // 1. who is asking? The Firebase sign-in token must belong to an active user of the ERP.
    const tok = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    let uid;
    try {
      const p = JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      uid = p.user_id || p.sub;
    } catch (e) { return deny(401, 'no token'); }
    if (!uid) return deny(401, 'no token');
    const fr = await fetch(
      `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT}/databases/(default)/documents/users/${uid}`,
      { headers: { Authorization: 'Bearer ' + tok } });
    if (!fr.ok) return deny(401, 'not a user');          // Firestore applies the database rules to this token
    const u = await fr.json();
    const f = u.fields || {};
    if (!f.active || f.active.booleanValue !== true) return deny(403, 'inactive');

    // 2. what may they ask? Only messages, with a fixed model and a size limit.
    const raw = await req.text();
    if (raw.length > 9_000_000) return deny(413, 'too large');
    let b;
    try { b = JSON.parse(raw); } catch (e) { return deny(400, 'bad json'); }
    const body = {
      model: env.MODEL || 'claude-sonnet-5-5',
      max_tokens: Math.min(Number(b.max_tokens) || 2000, 3000),
      messages: Array.isArray(b.messages) ? b.messages.slice(0, 12) : []
    };
    if (Array.isArray(b.tools) && b.tools.length) body.tools = b.tools.slice(0, 5);

    // 3. forward
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify(body)
    });
    return new Response(r.body, { status: r.status, headers: { ...cors, 'content-type': 'application/json' } });
  }
};
