// Small behaviours: filters on list pages, card flip on recipe pages, and the
// shopping list (kept in localStorage on this device).
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const KEY = 'recipe-playbook-list-v1';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { recipes: [] }; } catch { return { recipes: [] }; } };
  const save = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch {} badge(); };
  const badge = () => { const b = $('#list-count'); if (!b) return; const n = load().recipes.reduce((a, r) => a + r.items.filter((i) => !i.done).length, 0); b.textContent = n; b.hidden = n === 0; };
  badge();

  // ----- list pages: search and filters -----
  const tiles = $$('.shelf .tile');
  if (tiles.length && $('#q')) {
    const q = $('#q'), fMain = $('#f-main'), fCuisine = $('#f-cuisine'), fFrom = $('#f-from');
    let course = '';
    const params = new URLSearchParams(location.search);
    if (params.get('q')) q.value = params.get('q');
    const apply = () => {
      const words = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      let shown = 0;
      for (const t of tiles) {
        const d = t.dataset;
        const ok = (!course || d.course === course) && (!fMain || !fMain.value || d.mains.split(' ').includes(fMain.value)) && (!fCuisine || !fCuisine.value || d.cuisine.split(' ').includes(fCuisine.value)) && (!fFrom || !fFrom.value || d.from === fFrom.value) && words.every((w) => d.search.includes(w));
        t.hidden = !ok; if (ok) shown++;
      }
      for (const s of $$('.shelf')) s.hidden = !$$('.tile:not([hidden])', s).length;
      $('#none').hidden = shown !== 0;
      const filtered = course || words.length || [fMain, fCuisine, fFrom].some((f) => f && f.value);
      $('#count').textContent = filtered ? `${shown} of ${tiles.length} recipes` : '';
    };
    for (const c of $$('.chip')) c.addEventListener('click', () => { course = c.dataset.fCourse; $$('.chip').forEach((x) => x.classList.toggle('is-on', x === c)); apply(); });
    for (const el of [q, fMain, fCuisine, fFrom]) if (el) el.addEventListener('input', apply);
    apply();
  }

  // ----- recipe page: card sides -----
  for (const tab of $$('.side-tab')) tab.addEventListener('click', () => {
    $$('.side-tab').forEach((t) => t.classList.toggle('is-on', t === tab));
    $$('.side').forEach((s) => s.classList.toggle('is-on', s.dataset.side === tab.dataset.show));
  });

  // ----- recipe page: add to shopping list -----
  const actions = $('.r-actions[data-recipe]');
  if (actions) {
    const recipe = JSON.parse(actions.dataset.recipe);
    const checks = $$('.ing-check');
    const some = $('#add-some'), added = $('#added');
    const add = (indexes) => {
      const list = load();
      let entry = list.recipes.find((r) => r.id === recipe.id);
      if (!entry) { entry = { id: recipe.id, title: recipe.title, url: recipe.url, items: [] }; list.recipes.push(entry); }
      let n = 0;
      for (const i of indexes) { const it = recipe.items[i]; if (!it || entry.items.some((x) => x.i === i)) continue; entry.items.push({ i, t: it.t, q: it.q, k: it.k, n: it.n, done: false }); n++; }
      save(list);
      added.textContent = n ? `Added ${n} item${n === 1 ? '' : 's'} to your shopping list.` : 'Those are already on your list.';
    };
    $('#add-all').addEventListener('click', () => add(recipe.items.map((_, i) => i)));
    some.addEventListener('click', () => { add(checks.filter((c) => c.checked).map((c) => +c.dataset.i)); checks.forEach((c) => (c.checked = false)); some.hidden = true; });
    for (const c of checks) c.addEventListener('change', () => { const n = checks.filter((x) => x.checked).length; some.hidden = n === 0; some.textContent = `Add ${n} ticked item${n === 1 ? '' : 's'}`; });
  }

  // ----- add yours: send raw files -----
  const send = $('#send');
  if (send) send.addEventListener('submit', async (e) => {
    e.preventDefault();
    const status = $('#send-status'), button = $('button[type=submit]', send);
    const files = [...send.elements.files.files];
    const total = files.reduce((a, f) => a + f.size, 0);
    if (files.length > 40) { status.textContent = 'Please send at most 40 files at a time.'; return; }
    if (total > 95 * 1024 * 1024) { status.textContent = `Those files add up to ${Math.round(total / 1048576)} MB. Please send no more than 95 MB at a time.`; return; }
    button.disabled = true; status.textContent = files.length ? `Sending ${files.length} file${files.length === 1 ? '' : 's'}… keep this page open.` : 'Sending…';
    try {
      const res = await fetch(send.action, { method: 'POST', body: new FormData(send) });
      const out = await res.json().catch(() => ({}));
      if (res.ok && out.ok) { send.reset(); send.hidden = true; const p = document.createElement('p'); p.className = 'send-done'; p.textContent = `Thank you. We have your recipes${out.files ? ` (${out.files} file${out.files === 1 ? '' : 's'})` : ''}. Reference: ${out.id}.`; send.after(p); return; }
      status.textContent = out.error || 'That did not go through. Please try again.';
    } catch { status.textContent = 'That did not go through. Check your connection and try again.'; }
    button.disabled = false;
    if (window.turnstile) { try { window.turnstile.reset(); } catch {} }
  });

  // ----- shopping list page -----
  const sl = $('#sl');
  if (sl) {
    let view = 'combined';
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const render = () => {
      const list = load();
      const all = list.recipes.flatMap((r) => r.items.map((it) => ({ ...it, r })));
      $('#sl-empty').hidden = all.length > 0; $('#sl-tools').hidden = all.length === 0;
      const done = all.filter((i) => i.done).length;
      $('#sl-progress').textContent = all.length ? `${done} of ${all.length} checked off · ${list.recipes.length} recipe${list.recipes.length === 1 ? '' : 's'}` : '';
      if (!all.length) { sl.innerHTML = ''; return; }
      if (view === 'recipe') {
        sl.innerHTML = list.recipes.map((r) => `<section class="sl-group"><h2><a href="${esc(r.url)}">${esc(r.title)}</a><button class="sl-x" data-drop="${esc(r.id)}" aria-label="Remove ${esc(r.title)} from the list">Remove</button></h2><ul>${r.items.map((it) => `<li class="${it.done ? 'is-done' : ''}"><label><input type="checkbox" data-r="${esc(r.id)}" data-i="${it.i}" ${it.done ? 'checked' : ''}><span>${esc(it.t)}</span></label></li>`).join('')}</ul></section>`).join('');
      } else {
        const groups = new Map();
        for (const it of all) { const k = it.k || it.n.toLowerCase(); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
        const rows = [...groups].sort((a, b) => a[0].localeCompare(b[0])).map(([k, items]) => {
          const allDone = items.every((i) => i.done);
          const lines = items.map((it) => `<span class="sl-line${it.done ? ' is-done' : ''}"><b>${esc(it.q || '—')}</b> ${esc(it.n)} <i>${esc(it.r.title)}</i></span>`).join('');
          const nRecipes = new Set(items.map((i) => i.r.id)).size;
          const note = nRecipes > 1 ? `${nRecipes} recipes` : items.length > 1 ? `${items.length} amounts` : '';
          return `<li class="${allDone ? 'is-done' : ''}"><label><input type="checkbox" data-k="${esc(k)}" ${allDone ? 'checked' : ''}><span class="sl-name">${esc(k)}${note ? ` <em>${note}</em>` : ''}</span></label><div class="sl-lines">${lines}</div></li>`;
        }).join('');
        sl.innerHTML = `<section class="sl-group"><ul class="sl-combined">${rows}</ul></section>`;
      }
    };
    sl.addEventListener('change', (e) => {
      const c = e.target; if (c.type !== 'checkbox') return;
      const list = load();
      for (const r of list.recipes) for (const it of r.items) {
        if (c.dataset.k ? (it.k || it.n.toLowerCase()) === c.dataset.k : (r.id === c.dataset.r && String(it.i) === c.dataset.i)) it.done = c.checked;
      }
      save(list); render();
    });
    sl.addEventListener('click', (e) => { const b = e.target.closest('[data-drop]'); if (!b) return; const list = load(); list.recipes = list.recipes.filter((r) => r.id !== b.dataset.drop); save(list); render(); });
    for (const b of $$('.seg-b')) b.addEventListener('click', () => { view = b.dataset.view; $$('.seg-b').forEach((x) => x.classList.toggle('is-on', x === b)); render(); });
    $('#sl-clear').addEventListener('click', () => { if (confirm('Empty the whole shopping list?')) { save({ recipes: [] }); render(); } });
    $('#sl-clear-done').addEventListener('click', () => { const list = load(); for (const r of list.recipes) r.items = r.items.filter((i) => !i.done); list.recipes = list.recipes.filter((r) => r.items.length); save(list); render(); });
    $('#sl-copy').addEventListener('click', async () => {
      const text = load().recipes.map((r) => `${r.title}\n` + r.items.map((i) => `${i.done ? '[x]' : '[ ]'} ${i.t}`).join('\n')).join('\n\n');
      try { await navigator.clipboard.writeText(text); $('#sl-copy').textContent = 'Copied'; setTimeout(() => ($('#sl-copy').textContent = 'Copy as text'), 1500); } catch {}
    });
    render();
  }
})();
