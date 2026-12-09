// Validates every book and recipe. Exits 1 with a plain list of problems.
import { loadBooks } from './lib.mjs';
const { books, recipes, errors } = loadBooks();
if (errors.length) { console.error(`${errors.length} problem(s):\n` + errors.map((e) => ' - ' + e).join('\n')); process.exit(1); }
console.log(`ok: ${books.length} book(s), ${recipes.length} recipes`);
