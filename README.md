# Comic reader

A minimal reader for the image files in `docs/comics`.

## Local development

```sh
npm install
npm run dev
```

Use the story dropdown or the arrow keys to switch stories. Each story is rendered as a vertical stream of images.

## GitHub Pages

The Vite build writes the app to `docs/` with relative asset paths and preserves `docs/comics` and `docs/data`. Run:

```sh
npm run build
```

Then configure GitHub Pages to publish from the repository's `docs` folder.
