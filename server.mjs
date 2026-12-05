// Minimal secure OpenAI-compatible vision proxy for Street HUD 2.0.
// Node.js 20+. Keep API keys on this server, never in the browser or GitHub Pages.
import http from 'node:http';

const PORT = Number(process.env.PORT || 8787);
const API_KEY = process.env.AI_API_KEY;
const BASE_URL = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
const MODEL = process.env.AI_MODEL || 'gpt-4.1-mini';
const MAX_BODY = 9 * 1024 * 1024;

if (!API_KEY) {
  console.error('Missing AI_API_KEY environment variable.');
  process.exit(1);
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': process.env.ALLOWED_ORIGIN || '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
    return res.end();
  }
  if (req.method !== 'POST' || req.url !== '/api/chat') {
    res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'Not found' }));
  }
  const origin = req.headers.origin;
  const allowed = process.env.ALLOWED_ORIGIN;
  if (allowed && origin && origin !== allowed) {
    res.writeHead(403, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'Origin not allowed' }));
  }
  try {
    let raw = ''; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > MAX_BODY) throw new Error('Request too large'); raw += chunk; }
    const input = JSON.parse(raw || '{}');
    if (!Array.isArray(input.messages) || input.messages.length > 20) throw new Error('Invalid messages');
    const model = process.env.AI_MODEL || MODEL; // Model selection is controlled by the server, not the browser.
    const messages = input.messages.map((m, i) => {
      if (!['system', 'user', 'assistant'].includes(m.role) || typeof m.content !== 'string') throw new Error('Invalid message');
      if (i === 0 && m.role === 'system') return m;
      if (m.role === 'user' && i === input.messages.length - 1 && typeof input.image === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(input.image)) {
        return { role: 'user', content: [{ type: 'text', text: m.content }, { type: 'image_url', image_url: { url: input.image, detail: 'low' } }] };
      }
      return m;
    });
    const upstream = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST', headers: { 'Authorization': `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: 700 })
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) throw new Error(data.error?.message || `Provider returned ${upstream.status}`);
    const reply = data.choices?.[0]?.message?.content;
    if (!reply) throw new Error('Provider returned an empty answer');
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': allowed || '*' });
    res.end(JSON.stringify({ reply, model }));
  } catch (error) {
    const status = error.message === 'Request too large' ? 413 : 400;
    res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': allowed || '*' });
    res.end(JSON.stringify({ error: error.message || 'Request failed' }));
  }
});
server.listen(PORT, () => console.log(`Street HUD AI proxy listening on :${PORT}`));
