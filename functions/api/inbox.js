// Lets the repo's scheduled job see which uploads are waiting (ids and file
// counts only, never names or files) and mark them as announced.
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function allowed(request, env) {
  if (!env.INBOX_KEY) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([request.headers.get('authorization') || '', `Bearer ${env.INBOX_KEY}`].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export async function onRequestGet({ request, env }) {
  if (!(await allowed(request, env))) return json(401, { error: 'unauthorized' });
  const list = await env.SUBMISSIONS.list({ prefix: 'pending/', limit: 100 });
  const pending = [];
  for (const o of list.objects) { const body = await env.SUBMISSIONS.get(o.key); pending.push({ id: o.key.slice('pending/'.length), files: Number(body ? await body.text() : 0) }); }
  return json(200, { pending });
}

export async function onRequestPost({ request, env }) {
  if (!(await allowed(request, env))) return json(401, { error: 'unauthorized' });
  const id = new URL(request.url).searchParams.get('ack') || '';
  if (!/^[0-9a-f-]{10,40}$/.test(id)) return json(400, { error: 'bad id' });
  await env.SUBMISSIONS.delete(`pending/${id}`);
  return json(200, { ok: true });
}
