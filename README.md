# Grid website

The landing page for [Grid](https://github.com/ongrid-arch/grid): floor plans and plan
checks for architects.

It is a static page with no build step.

| File | Contents |
|---|---|
| `index.html` | The page |
| `styles.css` | Layout and the three themes: light (the default), blueprint and dark |
| `scene.js` | The animated figure: a building that rises from its floor plan |
| `site.js` | The theme switch, the copy buttons and the compatibility chips |
| `favicon.svg` | The icon |

## Preview

Serve the folder with any static server and open it in a browser:

```bash
python3 -m http.server 4321
```

Then open <http://localhost:4321>.

## After changing a file

`index.html` loads the stylesheet and the scripts with a version on the end
(`styles.css?v=3`). Raise that number when you change one of them, so browsers that
already have the old file fetch the new one.
