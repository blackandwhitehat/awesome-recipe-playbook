# Nana's Box

Family recipe boxes, kept the way they were written. Recipes passed down with love, from our family to yours.

The site is [nanasbox.com](https://nanasbox.com). Everything on it comes from this repo: when `main` changes, the site is rebuilt and published.

The first book is **Nana June's Box**: 150 recipes from June Aff and the Aff family, typed and handwritten on index cards between 1911 and 1975.

## How it is laid out

A **book** is one family's collection. A **recipe** is a folder: the recipe as plain text, and its pictures right beside it.

```
books/
  nana-june-aff/                  one family's book
    book.json                     title, family, story
    about/                        pictures for the book's own page
    recipes/
      snickerdoodles/             one folder per recipe
        recipe.md                 the recipe (see TEMPLATE.md)
        card-1.webp               the original card, front
        card-2.webp               the original card, back
        photo-1.jpg               the finished dish (optional)
site.config.json                  courses, cuisines, ingredient tag words
scripts/check.mjs                 validates every book and recipe
build.mjs                         builds the site into dist/
functions/                        receives files sent through the "Add yours" page
```

Pictures are tied to a recipe by where they are and what they are called, never by a list you have to keep in step:

- `card-1`, `card-2`, ... are the original card or page, in reading order.
- `photo-1`, `photo-2`, ... are photos of the dish. The first one becomes the recipe's cover.
- jpg, png or webp. The build resizes them and makes the thumbnails.

Tags: `course` and `cuisine` are set in the recipe; ingredient tags are worked out from the ingredient lines, and they also drive the shopping list.

## Add your family's recipes

Two ways, both described at [nanasbox.com/contribute](https://nanasbox.com/contribute/):

1. **Send the raw files** (photos of cards, scans, PDFs, documents) through the form on the site. We type them up and add them here.
2. **Open a pull request** with your own book folder. See [CONTRIBUTING.md](./CONTRIBUTING.md).

## Build

```
npm install
npm run check    # validate
npm run build    # site in dist/
```

## License

Recipes and photos: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Each book stays credited to the family that shared it.
