// Receives a family's raw recipe files (photos, scans, documents) from the
// "Add yours" page and keeps them in a private bucket until someone types
// them up and adds them to the repo. Nothing uploaded here is ever served
// back to the public.
const MAX_FILES = 40;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_BYTES = 95 * 1024 * 1024;
const ALLOWED = /\.(jpe?g|png|webp|heic|heif|gif|tiff?|pdf|txt|md|rtf|docx?|pages|odt)$/i;

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max);

export async function onRequestPost({ request, env }) {
  if (!env.SUBMISSIONS) return json(503, { error: 'Uploads are not switched on yet.' });
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return json(403, { error: 'Please send this from the site itself.' });
  if (Number(request.headers.get('content-length') || 0) > MAX_TOTAL_BYTES) return json(413, { error: 'That is more than 95 MB in one go. Please send it in two or three batches.' });

  let form;
  try { form = await request.formData(); } catch { return json(400, { error: 'The upload did not arrive whole. Please try again.' }); }
  if (clean(form.get('website'), 200)) return json(200, { ok: true, id: 'received' }); // hidden field only a bot fills in

  if (env.TURNSTILE_SECRET) {
    const body = new FormData();
    body.append('secret', env.TURNSTILE_SECRET);
    body.append('response', clean(form.get('cf-turnstile-response'), 4000));
    body.append('remoteip', request.headers.get('cf-connecting-ip') || '');
    const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body }).then((r) => r.json()).catch(() => ({ success: false }));
    if (!check.success) return json(403, { error: 'The "I am human" check did not pass. Please tick it again and resend.' });
  }

  const family = clean(form.get('family'), 120);
  const name = clean(form.get('name'), 120);
  const email = clean(form.get('email'), 200);
  const notes = clean(form.get('notes'), 5000);
  if (!family) return json(400, { error: 'Please tell us the family name for the book.' });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json(400, { error: 'Please give an email address so we can ask about anything we cannot read.' });
  if (form.get('agree') !== 'yes') return json(400, { error: 'Please tick the box to say these are yours to share.' });

  const files = form.getAll('files').filter((f) => f && typeof f === 'object' && typeof f.arrayBuffer === 'function' && f.size > 0);
  if (!files.length && notes.length < 40) return json(400, { error: 'Please attach at least one file, or type the recipe into the notes box.' });
  if (files.length > MAX_FILES) return json(400, { error: `Please send at most ${MAX_FILES} files at a time.` });
  let total = 0;
  for (const f of files) {
    if (!ALLOWED.test(f.name)) return json(400, { error: `"${f.name}" is not a kind of file we can read. Send photos, PDFs or documents.` });
    if (f.size > MAX_FILE_BYTES) return json(400, { error: `"${f.name}" is larger than 25 MB.` });
    total += f.size;
  }
  if (total > MAX_TOTAL_BYTES) return json(413, { error: 'That is more than 95 MB in one go. Please send it in two or three batches.' });

  const id = `${new Date().toISOString().slice(0, 10)}-${crypto.randomUUID().slice(0, 8)}`;
  const saved = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const safe = f.name.normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+/, '').slice(-80) || 'file';
    const key = `submissions/${id}/files/${String(i + 1).padStart(2, '0')}-${safe}`;
    await env.SUBMISSIONS.put(key, await f.arrayBuffer(), { httpMetadata: { contentType: 'application/octet-stream' } });
    saved.push({ key, name: f.name.slice(0, 200), size: f.size, type: clean(f.type, 100) });
  }
  const record = { id, received: new Date().toISOString(), family, name, email, notes, files: saved };
  await env.SUBMISSIONS.put(`submissions/${id}/submission.json`, JSON.stringify(record, null, 1), { httpMetadata: { contentType: 'application/json' } });
  await env.SUBMISSIONS.put(`pending/${id}`, String(saved.length));
  return json(200, { ok: true, id, files: saved.length });
}

export const onRequest = () => json(405, { error: 'POST only' });
