# djdaugherty.com

A photography site built with Jekyll and published by GitHub Pages. There is no theme.

## Add photos
Upload JPG, PNG, GIF or WebP files to `images/photos/`. That's all: the page builds itself.

- **Albums:** each subfolder is an album. `images/photos/pelotonia-2026/` shows as "Pelotonia 2026" and is added to the menu.
- **Order:** by filename. Start names with 01, 02, 03 to choose the order.
- **Captions:** from the filename. `01-finish-line.jpg` shows "Finish line". Camera names like `IMG_4821` get none.
- **Colors:** the page color and the strip at the bottom come from each photo by themselves.
- **Opening photo:** the file named `cover.jpg`, or the first photo if there isn't one.
- **Size:** about 2400 px on the long side keeps the page quick.
- **Privacy:** this repo is public, so remove location data first. HEIC files won't show.

## Change things
- `_config.yml`: name, email and Instagram
- `assets/site.css`: spacing and row height are at the top
- `assets/site.js`: the moving grains. `GRAINS` sets how many
