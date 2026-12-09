// Shared loader: reads every book and its recipe folders, validates them and
// derives tags. Used by the checker and the site build.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const site = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const courseSlugs = new Set(site.courses.map((c) => c.slug));
const IMAGE_NAME = /^(card|photo)-(\d+)\.(jpe?g|png|webp)$/i;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

export const slugify = (s) => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// "1½ cups sugar, sifted" -> {qty, unit, item}. Contributors may write an
// ingredient as a plain line; a structured {qty, unit, item, note} also works.
const UNITS = 'cups?|c\\.?|tablespoons?|tbsps?\\.?|tbls\\.?|tbs\\.?|T\\.?|teaspoons?|tsps?\\.?|t\\.?|pounds?|lbs?\\.?|ounces?|oz\\.?|pints?|pt\\.?|quarts?|qt\\.?|gallons?|cans?|pkgs?\\.?|packages?|cloves?|sticks?|slices?|pinch|dash|grams?|g|kg|ml|l';
const LINE = new RegExp(`^\\s*((?:about\\s+)?[\\d¼½¾⅓⅔⅛⅜⅝⅞/.,\\s-]*\\d[\\d¼½¾⅓⅔⅛⅜⅝⅞/.]*|[¼½¾⅓⅔⅛⅜⅝⅞])?\\s*(?:(${UNITS})\\s+(?:of\\s+)?)?(.+)$`, 'i');
export function parseIngredient(x) {
  if (x && typeof x === 'object') return { qty: String(x.qty ?? '').trim(), unit: String(x.unit ?? '').trim(), item: String(x.item ?? '').trim(), note: String(x.note ?? '').trim() };
  const m = String(x).match(LINE) || [];
  return { qty: (m[1] || '').trim(), unit: (m[2] || '').trim(), item: (m[3] || String(x)).trim(), note: '' };
}

export function ingredientTags(items) {
  const found = new Set();
  for (const it of items) {
    const text = ` ${it.item.toLowerCase()} `;
    let best = null;
    for (const [tag, words] of Object.entries(site.ingredient_tags)) {
      for (const w of words) if (text.includes(w) && (!best || w.length > best.w.length)) best = { tag, w, show: true };
    }
    // Pantry staples group shopping-list lines ("flour", "salt") but are too common to be useful tags.
    for (const [tag, words] of Object.entries(site.pantry_keys || {})) {
      for (const w of words) if (text.includes(w) && (!best || w.length > best.w.length)) best = { tag, w, show: false };
    }
    if (best) { if (best.show) found.add(best.tag); it.key = best.tag; } else it.key = it.item.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return [...found];
}

export function loadBooks() {
  const errors = [];
  const booksDir = join(root, 'books');
  const books = readdirSync(booksDir).filter((d) => existsSync(join(booksDir, d, 'book.json'))).sort().map((dir) => {
    const book = JSON.parse(readFileSync(join(booksDir, dir, 'book.json'), 'utf8'));
    if (book.id !== dir) errors.push(`books/${dir}/book.json: "id" must equal the folder name`);
    for (const k of ['title', 'family', 'description']) if (!book[k]) errors.push(`books/${dir}/book.json: "${k}" is required`);
    const recDir = join(booksDir, dir, 'recipes');
    const entries = existsSync(recDir) ? readdirSync(recDir).filter((f) => !f.startsWith('.')).sort() : [];
    book.dir = dir;
    book.recipes = entries.map((slug) => {
      const folder = join(recDir, slug);
      const where = `books/${dir}/recipes/${slug}/recipe.md`;
      if (!statSync(folder).isDirectory()) { errors.push(`books/${dir}/recipes/${slug}: every recipe is a folder; put this at recipes/${slug.replace(/\.[^.]+$/, '')}/recipe.md`); return null; }
      if (!existsSync(join(folder, 'recipe.md'))) { errors.push(`${where}: missing; every recipe folder needs a recipe.md`); return null; }
      const raw = readFileSync(join(folder, 'recipe.md'), 'utf8');
      const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
      if (!m) { errors.push(`${where}: must start with a front matter block between --- lines`); return null; }
      let fm;
      try { fm = YAML.parse(m[1]) || {}; } catch (e) { errors.push(`${where}: front matter is not valid YAML (${e.message.split('\n')[0]})`); return null; }
      if (slug !== slugify(slug)) errors.push(`${where}: the folder name must be lower-case words joined by hyphens`);
      if (!fm.title) errors.push(`${where}: "title" is required`);
      if (!fm.course || !courseSlugs.has(fm.course)) errors.push(`${where}: "course" must be one of ${[...courseSlugs].join(', ')}`);
      const rawParts = Array.isArray(fm.parts) && fm.parts.length ? fm.parts : [{ title: null, ingredients: fm.ingredients, steps: fm.steps }];
      const parts = rawParts.map((p) => ({ title: p.title || null, ingredients: (p.ingredients || []).map(parseIngredient).filter((i) => i.item), steps: (p.steps || []).map(String) }));
      const ingredients = parts.flatMap((p) => p.ingredients);
      const steps = parts.flatMap((p) => p.steps);
      if (!ingredients.length) errors.push(`${where}: at least one ingredient is required`);
      // Pictures live beside recipe.md and are found by name: card-1, card-2 … are
      // the original card or page in reading order; photo-1, photo-2 … are the dish.
      const captions = fm.captions && typeof fm.captions === 'object' ? fm.captions : {};
      const cards = [], dish = [];
      for (const f of readdirSync(folder).filter((x) => x !== 'recipe.md' && !x.startsWith('.')).sort((x, y) => x.localeCompare(y, 'en', { numeric: true }))) {
        const k = f.match(IMAGE_NAME);
        if (!k) { errors.push(`books/${dir}/recipes/${slug}/${f}: name pictures card-1.jpg, card-2.jpg (the original card) or photo-1.jpg, photo-2.jpg (the dish); jpg, png or webp`); continue; }
        if (statSync(join(folder, f)).size > MAX_IMAGE_BYTES) errors.push(`books/${dir}/recipes/${slug}/${f}: larger than 12 MB; please shrink it`);
        const pic = { file: f, path: join(folder, f), caption: captions[f] ? String(captions[f]) : '' };
        (k[1].toLowerCase() === 'card' ? cards : dish).push(pic);
      }
      for (const c of Object.keys(captions)) if (!existsSync(join(folder, c))) errors.push(`${where}: caption for ${c}, but there is no such picture in the folder`);
      const sourceKind = typeof fm.source === 'string' ? fm.source : fm.source?.kind || null;
      const cuisine = [].concat(fm.cuisine || []).map(slugify).filter(Boolean);
      const mains = ingredientTags(ingredients);
      const tags = [...new Set([].concat(fm.tags || []).map(slugify).filter(Boolean))];
      return {
        book: dir, slug, id: `${dir}/${slug}`, url: `/recipes/${dir}/${slug}/`, file: `recipes/${slug}/recipe.md`,
        title: String(fm.title || slug), titleSupplied: !!fm.title_supplied, from: fm.from || null, attribution: fm.attribution || null,
        publishedSource: fm.published_source || null, year: Number.isInteger(fm.year) ? fm.year : null, course: fm.course, cuisine, tags, mains,
        yield: fm.yield || null, oven: fm.oven || null, time: fm.time || null, sourceKind, cards, dish,
        parts, ingredients, steps, handwritten: fm.handwritten || [], unsure: fm.unsure || [], asWritten: fm.as_written || '', story: (m[2] || '').trim(),
      };
    }).filter(Boolean);
    return book;
  });
  return { books, recipes: books.flatMap((b) => b.recipes), errors };
}
