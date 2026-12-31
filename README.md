# djdaugherty.com

A small hand-built Jekyll site, published by GitHub Pages. There is no theme.

## Add photos
Upload JPG, PNG, GIF or WebP files to `images/photos/`. They appear on the Photos page and the home page.
- A subfolder becomes an album: `images/photos/pelotonia-2026/` shows as "Pelotonia 2026".
- The filename becomes the caption: `01-finish-line.jpg` shows "Finish line". Camera names like `IMG_4821` get none.
- This repo is public, so remove location data from photos first. HEIC files won't show.

In an article: `{% include photo.html file="photos/bike.jpg" caption="Day one" %}`

## Add an article
Create `_publications/my-article.md`:

    ---
    title: My article
    excerpt: One line that appears in the list.
    date: 2027-01-15
    comments: true
    ---
    Write in Markdown here.

Add `published: false` to keep a draft off the site.

## Where things are
- `_config.yml`: name, email, social links
- `index.md`: the About text
- `_layouts/home.html`: the home page, including the intro sentence
- `assets/site.css`: colors are at the top
- `assets/site.js`: the moving route, photo viewer and comments button
