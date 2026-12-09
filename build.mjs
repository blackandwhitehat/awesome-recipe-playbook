// Builds the static site into dist/ from books/*/recipes/*/recipe.md and the
// pictures that sit beside each one.
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { loadBooks, root, site, slugify } from './scripts/lib.mjs';

const dist = join(root, 'dist');
const { books, recipes, errors } = loadBooks();
if (errors.length) { console.error(`${errors.length} problem(s):\n` + errors.map((e) => ' - ' + e).join('\n')); process.exit(1); }

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const write = (path, html) => { const p = join(dist, path); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, html); };
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
if (existsSync(join(root, 'public'))) cpSync(join(root, 'public'), dist, { recursive: true });
for (const f of ['style.css', 'app.js']) cpSync(join(root, 'src', f), join(dist, f));
for (const b of books) if (existsSync(join(root, 'books', b.dir, 'about'))) cpSync(join(root, 'books', b.dir, 'about'), join(dist, 'img', b.dir, 'about'), { recursive: true });

// Every picture is published as /img/<book>/<recipe>/<name>.webp, at most 1600px wide.
const picUrl = (r, pic) => `/img/${r.book}/${r.slug}/${pic.file.replace(/\.[^.]+$/, '')}.webp`;
const img = (r, i = 0) => (r.cards[i] ? picUrl(r, r.cards[i]) : null);
const coverPic = (r) => r.dish[0] || r.cards[0] || null;   // a photo of the dish leads; otherwise the card
const cover = (r) => (coverPic(r) ? picUrl(r, coverPic(r)) : null);
const thumb = (r) => (coverPic(r) ? `/img/${r.book}/${r.slug}/thumb.webp` : null);
const abs = (u) => (u ? site.url + u : null);
const courseName = Object.fromEntries(site.courses.map((c) => [c.slug, c.name]));
const cuisineName = (c) => site.cuisines[c] || c.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
const bookOf = Object.fromEntries(books.map((b) => [b.dir, b]));
const courses = site.courses.filter((c) => recipes.some((r) => r.course === c.slug));
const count = (list) => { const m = new Map(); for (const x of list) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))); };
const cuisines = count(recipes.flatMap((r) => r.cuisine));
const mains = count(recipes.flatMap((r) => r.mains));
const people = count(recipes.filter((r) => r.from).map((r) => r.from));
const freeTags = count(recipes.flatMap((r) => r.tags));
const dated = recipes.filter((r) => r.year).sort((a, b) => a.year - b.year);
const tagUrl = (kind, value) => `/tags/${kind}/${slugify(value)}/`;

function page({ title, description, body, cls = '', image }) {
  const full = title ? `${title} · ${site.title}` : site.title;
  const d = description || site.description;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(d)}">
${site.noindex ? '<meta name="robots" content="noindex, nofollow">' : ''}
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(d)}">
<meta property="og:type" content="website">
${image ? `<meta property="og:image" content="${esc(image)}">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400..900;1,9..144,400..700&family=Special+Elite&family=Source+Serif+4:ital,opsz,wght@0,8..60,400..700;1,8..60,400..600&family=Caveat:wght@500;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='5' fill='%239c1c26'/%3E%3Crect x='5' y='8' width='22' height='16' rx='1.5' fill='%23f4ecd8'/%3E%3Cpath d='M8 13h16M8 17h16M8 21h10' stroke='%238aa5c4' stroke-width='1'/%3E%3C/svg%3E">
</head>
<body class="${cls}">
<header class="top">
  <a class="brand" href="/"><span class="brand-box" aria-hidden="true"></span><span>${esc(site.short_title)}</span></a>
  <nav>
    <a href="/recipes/">Recipes</a>
    <a href="/tags/">Tags</a>
    <a href="/books/">Books</a>
    <a href="/contribute/">Add yours</a>
    <a class="nav-list" href="/list/"><span class="nl-long">Shopping </span><span class="nl-short">list</span> <b id="list-count" hidden>0</b></a>
  </nav>
</header>
${body}
<footer class="foot">
  <p class="foot-line">${esc(site.tagline)}</p>
  <p class="foot-small">${plural(recipes.length, 'recipe')} in ${plural(books.length, 'book')}. Every recipe is a plain text file in <a href="https://github.com/${site.repo}">a public folder</a> that anyone can read, correct or add to. <a href="/contribute/">Add your family's</a>.</p>
</footer>
<script src="/app.js" defer></script>
</body>
</html>`;
}

const tilt = (i) => [-2.2, 1.4, -0.8, 2.1, -1.5, 0.9, 1.8, -1.1][i % 8];
function tile(r, i = 0) {
  const search = [r.title, r.from, r.attribution, courseName[r.course], ...r.cuisine.map(cuisineName), ...r.tags, ...r.ingredients.map((x) => x.item)].filter(Boolean).join(' ').toLowerCase();
  const photo = cover(r) ? `<span class="tile-photo${r.dish.length ? ' tile-dish' : ''}"><img loading="lazy" src="${thumb(r)}" alt="${r.dish.length ? esc(r.title) : `The recipe card for ${esc(r.title)}`}"></span>` : `<span class="tile-photo tile-blank"><span>${esc(r.title)}</span></span>`;
  return `<a class="tile" href="${r.url}" style="--tilt:${tilt(i)}deg" data-course="${r.course}" data-cuisine="${r.cuisine.join(' ')}" data-mains="${esc(r.mains.map(slugify).join(' '))}" data-from="${esc(r.from || '')}" data-book="${r.book}" data-search="${esc(search)}">
  ${photo}
  <span class="tile-label"><span class="tile-title">${esc(r.title)}</span>${r.from || r.attribution ? `<span class="tile-who">${esc(r.from || r.attribution)}${r.year ? `, ${r.year}` : ''}</span>` : ''}</span>
</a>`;
}
const tileGrid = (list) => `<div class="tiles">${list.map(tile).join('\n')}</div>`;

// ---------- home ----------
{
  const first = books[0];
  const featured = (first.featured || []).map((s) => first.recipes.find((r) => r.slug === s)).filter(Boolean);
  const fan = featured.filter((r) => r.cards.length).slice(0, 5).map((r, i) => `<a class="fan-card fan-${i}" href="${r.url}"><img src="${img(r)}" alt="Recipe card: ${esc(r.title)}"></a>`).join('\n');
  const years = dated.length ? `${dated[0].year}–${dated[dated.length - 1].year}` : '';
  const dividers = courses.map((c) => { const rs = recipes.filter((r) => r.course === c.slug); return `<a class="divider" href="/recipes/#${c.slug}"><span class="divider-tab">${esc(c.name)}</span><span class="divider-count">${rs.length}</span><span class="divider-sample">${rs.slice(0, 4).map((r) => esc(r.title)).join(' · ')}</span></a>`; }).join('\n');
  const ppl = people.map(([name, n]) => { const rs = recipes.filter((r) => r.from === name); return `<a class="person" href="${tagUrl('from', name)}"><span class="person-name">${esc(name)}</span><span class="person-count">${plural(n, 'card')}</span><span class="person-list">${rs.slice(0, 3).map((r) => esc(r.title)).join(', ')}${n > 3 ? ', …' : ''}</span></a>`; }).join('\n');
  const line = dated.map((r) => `<a class="when" href="${r.url}"><span class="when-year">${r.year}</span><span class="when-title">${esc(r.title)}</span>${r.attribution ? `<span class="when-who">${esc(r.attribution)}</span>` : ''}</a>`).join('\n');
  const cloud = mains.slice(0, 28).map(([t, n]) => `<a class="tag" href="${tagUrl('ingredient', t)}">${esc(t)} <i>${n}</i></a>`).join('') ;
  write('index.html', page({
    title: '', cls: 'home', image: abs(cover(featured[0] || recipes[0])),
    body: `<main>
<section class="hero">
  <div class="hero-text">
    <p class="kicker">${esc(site.tagline)}</p>
    <h1>Straight from Nana's recipe box.</h1>
    <p class="lede">It starts with ${esc(first.title)}. ${esc(first.keeper || first.family)}'s recipe box holds ${first.recipes.length} recipes: snickerdoodles dated June 1967, Anna Malehorn's sand tarts, crab imperial, shoo fly pie. Every one is shown on its original card, next to a copy you can read, shop for and cook from.</p>
    <p class="hero-actions"><a class="btn" href="/books/${first.dir}/">Open ${esc(first.title)}</a><a class="btn btn-ghost" href="/recipes/">All ${recipes.length} recipes</a></p>
    <dl class="stats"><div><dt>${recipes.length}</dt><dd>recipes</dd></div><div><dt>${people.length}</dt><dd>names on the cards</dd></div><div><dt>${years}</dt><dd>dates on the cards</dd></div></dl>
  </div>
  <div class="fan" aria-label="A few cards from the box">${fan}</div>
</section>
<section class="band" id="box">
  <h2>What's in the box</h2>
  <div class="dividers">${dividers}</div>
</section>
<section class="band band-cream" id="people">
  <h2>Whose recipes these are</h2>
  <p class="band-note">Names as the cards give them. E.W.M. is June's mother, Eugenie Malehorn, and C.C.M. her father, Clarence. Cards marked “Mother M.” or “Mother Malehorn” are filed under Anna Malehorn.</p>
  <div class="people">${ppl}</div>
</section>
<section class="band" id="cook">
  <h2>Cook by what you have</h2>
  <p class="band-note">Pick an ingredient. Add any recipe to the shopping list and check things off as you go.</p>
  <div class="tagcloud">${cloud}</div>
  <p class="more"><a href="/tags/">Every tag: ingredients, cuisines, people</a></p>
</section>
<section class="band band-cream" id="years">
  <h2>Dated cards, oldest first</h2>
  <div class="timeline">${line}</div>
</section>
<section class="band band-invite">
  <h2>Your Nana has a box like this</h2>
  <p class="band-note">This site is built to hold more than one. Send us photos of the cards and we'll do the rest, or add them yourself as plain text files.</p>
  <p><a class="btn" href="/contribute/">How to add your family's recipes</a></p>
</section>
</main>`,
  }));
}

// ---------- all recipes ----------
function listPage({ path, title, heading, intro, list, description }) {
  const used = site.courses.filter((c) => list.some((r) => r.course === c.slug));
  const chips = used.map((c) => `<button class="chip" data-f-course="${c.slug}">${esc(c.name)} <i>${list.filter((r) => r.course === c.slug).length}</i></button>`).join('');
  const cu = count(list.flatMap((r) => r.cuisine));
  const mn = count(list.flatMap((r) => r.mains));
  const fr = count(list.filter((r) => r.from).map((r) => r.from));
  const sel = (id, label, opts) => (opts.length > 1 ? `<label class="sel"><span>${label}</span><select id="${id}"><option value="">Any</option>${opts.map(([v, n, text]) => `<option value="${esc(v)}">${esc(text || v)} (${n})</option>`).join('')}</select></label>` : '');
  const shelves = used.map((c) => `<section class="shelf" id="${c.slug}" data-shelf="${c.slug}"><h2><span>${esc(c.name)}</span></h2>${tileGrid(list.filter((r) => r.course === c.slug))}</section>`).join('\n');
  write(path, page({
    title, cls: 'list', description,
    body: `<main>
<section class="list-head">
  <h1>${heading}</h1>
  ${intro ? `<p class="list-intro">${intro}</p>` : ''}
  <div class="tools">
    <input id="q" type="search" placeholder="Search a recipe or an ingredient: molasses, crab, lemon…" autocomplete="off" aria-label="Search recipes">
    ${sel('f-main', 'Ingredient', mn.map(([v, n]) => [slugify(v), n, v]))}
    ${sel('f-cuisine', 'Cuisine', cu.map(([v, n]) => [v, n, cuisineName(v)]))}
    ${sel('f-from', 'From', fr)}
  </div>
  <div class="chips"><button class="chip is-on" data-f-course="">Everything <i>${list.length}</i></button>${chips}</div>
  <p id="count" class="count" aria-live="polite"></p>
</section>
${shelves}
<p id="none" class="none" hidden>Nothing in the box matches that. Try a shorter word or clear a filter.</p>
</main>`,
  }));
}
listPage({ path: 'recipes/index.html', title: 'All recipes', heading: `All ${recipes.length} recipes`, list: recipes, description: `All ${recipes.length} recipes, searchable by name, ingredient, cuisine and person.` });

// ---------- books ----------
write('books/index.html', page({
  title: 'Books', cls: 'books',
  body: `<main class="wrap"><h1 class="page-h">Books</h1><p class="list-intro">Each book is one family's collection.</p>
<div class="booklist">${books.map((b) => `<a class="book" href="/books/${b.dir}/"><span class="book-icon">${esc(b.icon || '🍽️')}</span><span class="book-title">${esc(b.title)}</span>${b.family_name || typeof b.family === 'string' ? `<span class="book-family">${esc(b.family_name || b.family)}</span>` : ''}<span class="book-desc">${esc(b.description)}</span><span class="book-count">${plural(b.recipes.length, 'recipe')}</span></a>`).join('\n')}
<a class="book book-new" href="/contribute/"><span class="book-icon">＋</span><span class="book-title">Your family's book</span><span class="book-desc">Recipes and photos in a folder. Here is how to send them.</span></a></div></main>`,
}));
for (const b of books) {
  const fam = (b.family || []).map((f) => { const has = f.tag && recipes.some((r) => r.from === f.tag); return `<li><b>${has ? `<a href="${tagUrl('from', f.tag)}">${esc(f.name)}</a>` : esc(f.name)}</b><span>${esc(f.relation)}</span></li>`; }).join('');
  const story = (b.story || []).map((p) => `<p>${esc(p)}</p>`).join('');
  const album = (b.album || []).map((a) => `<figure class="album-item"><a href="/img/${b.dir}/${a.src}" target="_blank" rel="noopener"><img loading="lazy" src="/img/${b.dir}/${a.src}" alt="${esc(a.title)}"></a><figcaption><b>${esc(a.title)}</b>${esc(a.caption)}</figcaption></figure>`).join('');
  const about = story || fam ? `</p><div class="book-about"><div class="book-story">${b.portrait ? `<figure class="book-portrait"><img src="/img/${b.dir}/${b.portrait.src}" alt="Portrait of ${esc(b.portrait.caption)}"><figcaption>${esc(b.portrait.caption)}</figcaption></figure>` : ''}${story}</div>${fam ? `<ul class="book-family-list">${fam}</ul>` : ''}</div>${album ? `<div class="album">${album}</div>` : ''}<p class="list-intro">` : '';
  listPage({ path: `books/${b.dir}/index.html`, title: b.title, heading: esc(b.title), intro: `${esc(b.description)}${about}`, list: b.recipes, description: b.description });
}

// ---------- tags ----------
const tagKinds = [
  { kind: 'ingredient', title: 'By ingredient', items: mains, of: (r) => r.mains, label: (v) => v },
  { kind: 'cuisine', title: 'By cuisine', items: cuisines, of: (r) => r.cuisine, label: cuisineName },
  { kind: 'from', title: 'By person', items: people, of: (r) => (r.from ? [r.from] : []), label: (v) => v },
  { kind: 'tag', title: 'Other tags', items: freeTags, of: (r) => r.tags, label: (v) => v },
];
write('tags/index.html', page({
  title: 'Tags', cls: 'tags',
  body: `<main class="wrap"><h1 class="page-h">Tags</h1>
${tagKinds.filter((k) => k.items.length).map((k) => `<section class="tagsec"><h2>${k.title}</h2><div class="tagcloud">${k.items.map(([v, n]) => `<a class="tag" href="${tagUrl(k.kind, v)}">${esc(k.label(v))} <i>${n}</i></a>`).join('')}</div></section>`).join('\n')}
<section class="tagsec"><h2>By course</h2><div class="tagcloud">${courses.map((c) => `<a class="tag" href="/recipes/#${c.slug}">${esc(c.name)} <i>${recipes.filter((r) => r.course === c.slug).length}</i></a>`).join('')}</div></section>
</main>`,
}));
for (const k of tagKinds) for (const [v, n] of k.items) {
  const list = recipes.filter((r) => k.of(r).includes(v));
  const what = k.kind === 'from' ? `Recipes from ${esc(v)}` : k.kind === 'ingredient' ? `Recipes with ${esc(v)}` : k.kind === 'cuisine' ? `${esc(cuisineName(v))} recipes` : `Tagged “${esc(v)}”`;
  write(`tags/${k.kind}/${slugify(v)}/index.html`, page({
    title: what.replace(/&[a-z]+;/g, ''), cls: 'tagpage',
    body: `<main class="wrap"><nav class="crumbs"><a href="/tags/">Tags</a><span>›</span><span>${k.title}</span></nav><h1 class="page-h">${what}</h1><p class="list-intro">${plural(n, 'recipe')}.</p>${tileGrid(list)}</main>`,
  }));
}

// ---------- recipe pages ----------
const fmtIng = (x, i) => `<li><label><input type="checkbox" class="ing-check" data-i="${i}"><span class="q">${esc([x.qty, x.unit].filter(Boolean).join(' '))}</span><span class="i">${esc(x.item)}${x.note ? ` <em>${esc(x.note)}</em>` : ''}</span></label></li>`;
for (const b of books) b.recipes.forEach((r, idx) => {
  const prev = b.recipes[(idx - 1 + b.recipes.length) % b.recipes.length];
  const next = b.recipes[(idx + 1) % b.recipes.length];
  const sideName = (i) => (i === 0 ? 'Front' : r.cards.length > 2 ? `Side ${i + 1}` : 'Back');
  const sides = r.cards.map((p, i) => `<figure class="side${i === 0 ? ' is-on' : ''}" data-side="${i}"><a href="${img(r, i)}" target="_blank" rel="noopener"><img ${i ? 'loading="lazy"' : ''} src="${img(r, i)}" alt="${sideName(i)} of the original recipe card for ${esc(r.title)}"></a></figure>`).join('\n');
  const tabs = r.cards.length > 1 ? `<div class="side-tabs" role="tablist">${r.cards.map((p, i) => `<button role="tab" class="side-tab${i === 0 ? ' is-on' : ''}" data-show="${i}">${sideName(i)}</button>`).join('')}</div>` : '';
  let n = 0;
  const parts = r.parts.map((part) => `${part.title && r.parts.length > 1 ? `<h3 class="part-h">${esc(part.title)}</h3>` : ''}
${part.ingredients.length ? `<ul class="ings">${part.ingredients.map((x) => fmtIng(x, n++)).join('')}</ul>` : ''}
${part.steps.length ? `<ol class="steps">${part.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : '<p class="no-steps">The card lists ingredients only. It gives no method.</p>'}`).join('\n');
  const facts = [r.oven ? `<div><dt>Oven and time</dt><dd>${esc(r.oven)}</dd></div>` : '', r.time ? `<div><dt>Time</dt><dd>${esc(r.time)}</dd></div>` : '', r.yield ? `<div><dt>Makes</dt><dd>${esc(r.yield)}</dd></div>` : ''].join('');
  const tags = [`<a class="tag" href="/recipes/#${r.course}">${esc(courseName[r.course])}</a>`, ...r.cuisine.map((c) => `<a class="tag" href="${tagUrl('cuisine', c)}">${esc(cuisineName(c))}</a>`), ...r.mains.map((t) => `<a class="tag tag-ing" href="${tagUrl('ingredient', t)}">${esc(t)}</a>`), ...r.tags.map((t) => `<a class="tag" href="${tagUrl('tag', t)}">${esc(t)}</a>`)].join('');
  const pen = r.handwritten.length ? `<section class="pen"><h3>Written on the card by hand</h3><ul>${r.handwritten.map((a) => `<li><span class="pen-text">${esc(a.text)}</span><span class="pen-what">${esc(a.what)}</span></li>`).join('')}</ul></section>` : '';
  const unsure = r.unsure.length ? `<section class="unsure"><h3>Hard to read on the card</h3><p>These words or amounts could not be read with certainty. Check them against the photograph before you cook.</p><ul>${r.unsure.map((u) => `<li><b>${esc(u.text)}</b> ${esc(u.why)}</li>`).join('')}</ul></section>` : '';
  const listData = { id: r.id, title: r.title, url: r.url, items: r.ingredients.map((x) => ({ t: [x.qty, x.unit, x.item].filter(Boolean).join(' '), q: [x.qty, x.unit].filter(Boolean).join(' '), k: x.key, n: x.item })) };
  const ld = { '@context': 'https://schema.org', '@type': 'Recipe', name: r.title, author: r.from ? { '@type': 'Person', name: r.from } : undefined, recipeCategory: courseName[r.course], recipeCuisine: r.cuisine.map(cuisineName).join(', ') || undefined, keywords: [...r.mains, ...r.tags].join(', ') || undefined, recipeIngredient: r.ingredients.map((x) => [x.qty, x.unit, x.item].filter(Boolean).join(' ')), recipeInstructions: r.steps.map((s) => ({ '@type': 'HowToStep', text: s })), recipeYield: r.yield || undefined, image: abs(cover(r)) || undefined };
  const meta = [r.sourceKind, r.cards.length > 1 ? `${r.cards.length} sides` : '', r.year ? `dated ${r.year}` : '', r.publishedSource ? `from ${r.publishedSource}` : ''].filter(Boolean).join(' · ');
  write(`recipes/${r.book}/${r.slug}/index.html`, page({
    title: r.title, cls: 'recipe', image: abs(cover(r)),
    description: `${r.title}${r.attribution ? ` (${r.attribution})` : ''}, from ${b.title}${r.cards.length ? ', shown with the original card' : ''}.`,
    body: `<main>
<nav class="crumbs"><a href="/books/${b.dir}/">${esc(b.title)}</a><span>›</span><a href="/recipes/#${r.course}">${esc(courseName[r.course])}</a></nav>
<header class="r-head">
  <h1>${esc(r.title)}</h1>
  ${r.titleSupplied ? '<p class="r-supplied">The card has no title. This one describes what it makes.</p>' : ''}
  ${r.attribution ? `<p class="r-who">${esc(r.attribution)}</p>` : ''}
  <p class="r-meta">${esc(meta)}${r.from ? ` · <a href="${tagUrl('from', r.from)}">more from ${esc(r.from)}</a>` : ''}</p>
  <p class="r-tags">${tags}</p>
</header>
<div class="r-grid">
  ${r.cards.length || r.dish.length ? `<div class="r-pics">
  ${r.dish.length ? `<section class="r-dish" aria-label="Photos of the dish">${r.dish.map((d, i) => `<figure><a href="${picUrl(r, d)}" target="_blank" rel="noopener"><img ${i ? 'loading="lazy"' : ''} src="${picUrl(r, d)}" alt="${esc(d.caption || r.title)}"></a>${d.caption ? `<figcaption>${esc(d.caption)}</figcaption>` : ''}</figure>`).join('')}</section>` : ''}
  ${r.cards.length ? `<section class="r-card" aria-label="The original card">
    <div class="cloth">${sides}</div>
    ${tabs}
    <p class="r-card-note">The original card. Tap it to open the full photograph.</p>
  </section>` : ''}
  </div>` : ''}
  <section class="r-text">
    <div class="index-card">
      <h2 class="ic-title">${esc(r.title)}</h2>
      ${facts ? `<dl class="facts">${facts}</dl>` : ''}
      ${parts}
    </div>
    <div class="r-actions" data-recipe='${esc(JSON.stringify(listData))}'>
      <button class="btn btn-small" id="add-all">Add all to shopping list</button>
      <button class="btn btn-small btn-ghost-dark" id="add-some" hidden>Add ticked items</button>
      <a class="btn btn-small btn-ghost-dark" href="/list/">Open list</a>
      <button class="btn btn-small btn-ghost-dark" onclick="window.print()">Print</button>
      <p class="r-added" id="added" aria-live="polite"></p>
    </div>
    ${pen}
    ${unsure}
    ${r.story ? `<section class="story"><h3>About this recipe</h3>${r.story.split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join('')}</section>` : ''}
    ${r.asWritten ? `<details class="verbatim"><summary>Exactly as written on the card</summary><pre>${esc(r.asWritten)}</pre></details>` : ''}
    <p class="fix"><a href="https://github.com/${site.repo}/edit/main/books/${r.book}/${r.file}" rel="noopener">Spot a mistake? Correct this recipe</a></p>
  </section>
</div>
<nav class="pager"><a href="${prev.url}"><span>Previous card</span>${esc(prev.title)}</a><a href="${next.url}"><span>Next card</span>${esc(next.title)}</a></nav>
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</main>`,
  }));
});

// ---------- shopping list ----------
write('list/index.html', page({
  title: 'Shopping list', cls: 'listpage',
  body: `<main class="wrap">
<h1 class="page-h">Shopping list</h1>
<p class="list-intro">Add ingredients from any recipe, then check them off as you shop. The list is kept on this device.</p>
<div class="sl-tools" hidden id="sl-tools">
  <div class="seg" role="tablist"><button class="seg-b is-on" data-view="combined">Combined</button><button class="seg-b" data-view="recipe">By recipe</button></div>
  <button class="btn btn-small btn-ghost-dark" id="sl-copy">Copy as text</button>
  <button class="btn btn-small btn-ghost-dark" onclick="window.print()">Print</button>
  <button class="btn btn-small btn-ghost-dark" id="sl-clear-done">Remove checked</button>
  <button class="btn btn-small btn-ghost-dark" id="sl-clear">Empty the list</button>
</div>
<p id="sl-progress" class="count" aria-live="polite"></p>
<div id="sl"></div>
<div id="sl-empty" class="sl-empty"><p>Your list is empty.</p><p><a class="btn" href="/recipes/">Pick a recipe</a></p></div>
</main>`,
}));

// ---------- contribute / about ----------
const template = readFileSync(join(root, 'TEMPLATE.md'), 'utf8');
write('contribute/index.html', page({
  title: 'Add your family’s recipes', cls: 'prosepage',
  body: `<main class="prose">
<h1>Add your family's recipes</h1>
<p>Nana June's box was the first book here. Yours can be the next. There are two ways to send it.</p>
<h2>1. Send us the files</h2>
<p>Photograph the cards, front and back, or send scans, a PDF or a typed document. We read every one, type it up, and add it to the site as your family's book. Photos of the finished dishes are welcome too.</p>
<form class="send" id="send" action="/api/submit" method="post" enctype="multipart/form-data">
  <label>Family name for the book<input name="family" required maxlength="120" placeholder="The Rossi family" autocomplete="off"></label>
  <label>Your name<input name="name" maxlength="120" autocomplete="name"></label>
  <label>Your email, so we can ask about anything we can't read<input name="email" type="email" required maxlength="200" autocomplete="email"></label>
  <label>Recipe files: photos, scans, PDFs or documents (up to 40 files, 95 MB at a time)<input name="files" type="file" multiple accept="image/*,.heic,.heif,.pdf,.txt,.md,.rtf,.doc,.docx,.pages,.odt"></label>
  <label>Anything we should know: whose recipes these are, who the names on the cards are, dates, stories<textarea name="notes" rows="5" maxlength="5000"></textarea></label>
  <label class="send-hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
  <label class="send-check"><input type="checkbox" name="agree" value="yes" required><span>These recipes and photos are mine or my family's to share, and I'm happy for them to be published here under CC BY-SA 4.0.</span></label>
  ${site.turnstile_sitekey ? `<div class="cf-turnstile" data-sitekey="${esc(site.turnstile_sitekey)}"></div>` : ''}
  <button class="btn" type="submit">Send the recipes</button>
  <p class="send-status" id="send-status" aria-live="polite"></p>
</form>
<p class="send-small">Your files and email address are kept private. Only the finished recipes, and the pictures you sent of cards and dishes, go on the site.</p>
<h2>2. Or add them yourself on GitHub</h2>
<p>Every recipe on this site lives in <a href="https://github.com/${site.repo}">a public folder on GitHub</a>, and the site is rebuilt from it whenever it changes.</p>
<ol>
<li>Open the folder on GitHub and press <b>Fork</b>.</li>
<li>Make a folder for your family: <code>books/your-family-name/</code>, with a <code>book.json</code> describing the book (copy Nana's).</li>
<li>Give each recipe its own folder: <code>books/your-family-name/recipes/apple-cake/</code>. Copy <code>TEMPLATE.md</code> into it as <code>recipe.md</code> and fill it in.</li>
<li>Put the recipe's pictures in the same folder. Name photos of the original card <code>card-1.jpg</code>, <code>card-2.jpg</code>, and photos of the dish <code>photo-1.jpg</code>, <code>photo-2.jpg</code>. That is all it takes; the site finds them by name.</li>
<li>Open a pull request. A check tells you if anything is missing, and once it is merged your book is on the site within a few minutes.</li>
</ol>
<pre class="code">books/your-family-name/
  book.json
  recipes/
    apple-cake/
      recipe.md      the recipe
      card-1.jpg     the original card, front
      card-2.jpg     the original card, back
      photo-1.jpg    the cake itself</pre>
<h2>What a recipe file looks like</h2>
<pre class="code">${esc(template)}</pre>
<h2>House rules</h2>
<ul>
<li><b>Copy the card, don't improve it.</b> Keep the quantities, the order and the odd spellings. If the card gives no oven temperature, leave it out.</li>
<li><b>Say what you couldn't read.</b> List doubtful words or amounts under <code>unsure</code>. The photograph is the authority.</li>
<li><b>Credit the person.</b> <code>from</code> is whose recipe it is; <code>attribution</code> is exactly what the card says.</li>
<li><b>Tag generously.</b> <code>course</code> and <code>cuisine</code> come from short lists; ingredient tags are worked out for you from the ingredient lines.</li>
<li><b>Only share what's yours to share.</b> Family recipes and your own photos. Recipes are published under CC BY-SA 4.0.</li>
</ul>
</main>${site.turnstile_sitekey ? '\n<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>' : ''}`,
}));
write('404.html', page({ title: 'Not in the box', body: `<main class="prose"><h1>That card isn't in the box</h1><p><a href="/recipes/">Look through all the recipes</a>.</p></main>` }));
// ---------- data: one file other tools can read ----------
write('recipes.json', JSON.stringify({ title: site.title, url: site.url, books: books.map((b) => ({ id: b.id, title: b.title, description: b.description, url: `/books/${b.dir}/`, recipes: b.recipes.length })),
  recipes: recipes.map((r) => ({ id: r.id, title: r.title, url: r.url, book: r.book, course: r.course, cuisine: r.cuisine, tags: r.tags, main_ingredients: r.mains, from: r.from, year: r.year,
    cards: r.cards.map((c) => picUrl(r, c)), photos: r.dish.map((d) => picUrl(r, d)), ingredients: r.ingredients.map((i) => [i.qty, i.unit, i.item].filter(Boolean).join(' ')) })) }));

// ---------- pictures ----------
{
  const jobs = [];
  for (const r of recipes) {
    for (const pic of [...r.cards, ...r.dish]) jobs.push(async () => {
      const to = join(dist, picUrl(r, pic)); mkdirSync(dirname(to), { recursive: true });
      const meta = await sharp(pic.path).metadata();
      if (meta.format === 'webp' && meta.width <= 1600) cpSync(pic.path, to);
      else await sharp(pic.path).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 82 }).toFile(to);
    });
    const c = coverPic(r);
    if (c) jobs.push(async () => { const to = join(dist, thumb(r)); mkdirSync(dirname(to), { recursive: true }); await sharp(c.path).rotate().resize({ width: 520, withoutEnlargement: true }).webp({ quality: 76 }).toFile(to); });
  }
  for (let i = 0; i < jobs.length; i += 12) await Promise.all(jobs.slice(i, i + 12).map((j) => j()));
}
console.log(`built ${recipes.length} recipes in ${books.length} book(s); ${mains.length} ingredient tags, ${cuisines.length} cuisines, ${people.length} people`);
