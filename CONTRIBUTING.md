# Contributing

A book is one family's recipe collection. Add a new book, add a recipe to a book you belong to, or correct a transcription.

Not a GitHub person? Send the photos or files through [nanasbox.com/contribute](https://nanasbox.com/contribute/) and we will file them for you.

## Add a recipe

1. Fork the repo and create a branch.
2. Make a folder for the recipe: `books/<book-id>/recipes/<recipe-name>/` (lower-case words joined by hyphens).
3. Copy `TEMPLATE.md` into it as `recipe.md` and fill it in. Only `title`, `course` and at least one ingredient are required.
4. Put the recipe's pictures in the same folder:
   - `card-1.jpg`, `card-2.jpg`, ... for the original card or page, in reading order.
   - `photo-1.jpg`, `photo-2.jpg`, ... for photos of the dish.
   You do not list them in `recipe.md`; they are found by name. Add a line under `captions` if you want words under one.
5. Run `npm install && npm run check`, then open a pull request.

## Start a new book

Create `books/<your-family>/book.json` (copy `books/nana-june-aff/book.json`), then add recipes as above. Pictures for the book's own page (a portrait, a family photo) go in `books/<your-family>/about/`.

## Correct a recipe

Every recipe page on the site has a "Correct this recipe" link that opens its `recipe.md` for editing.

## House rules

- Copy the card, do not improve it. Keep quantities, order and spellings. If the card gives no oven temperature, leave it out.
- Say what you could not read under `unsure`. The photograph is the authority.
- `from` is whose recipe it is. `attribution` is exactly what the card says.
- `course` comes from the list in `site.config.json`. `cuisine` and `tags` are free, lower-case, hyphenated.
- Ingredient tags are worked out from the ingredient lines; you do not write them.
- Only share recipes and photos that are yours to share. No dashes used as punctuation in recipe text; use commas or periods.

## License

By contributing you agree your contribution is licensed under CC BY-SA 4.0.
