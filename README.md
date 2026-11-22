# Grid website

The landing page for [Grid](https://github.com/ongrid-arch/grid): floor plans for AI agents.

It is a static page with no build step.

| File | Contents |
|---|---|
| `index.html` | The page |
| `styles.css` | Layout and the three themes: light (the default), blueprint and dark |
| `scene.js` | The animated figure: a building that rises from its floor plan |
| `site.js` | The theme switch, the copy buttons and the compatibility chips |
| `favicon.svg` | The icon |
| `scripts/check-grid.mjs` | The check that the page says only what is true of Grid's repository |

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

## Checking the page against Grid

The page says only what is true of Grid's repository. `scripts/check-grid.mjs` holds it to a
checkout of [ongrid-arch/grid](https://github.com/ongrid-arch/grid):

```bash
node scripts/check-grid.mjs ../grid
```

It fails when a link or a path the page names is not in the checkout, when the licence, the
number of packages, the export formats or the publishing line no longer match it, when a
sentence says a plan is correct, complies or is approved, or when a part of the page mentions
checks without the label "General guidance, not your local rules". The `check` workflow runs it
against Grid's `main` on every pull request and once a day. It needs Node 22 and nothing else.

A file the person writes, such as `plan.json`, is not in the repository: list it in
`WRITTEN_BY_THE_PERSON` in the script when the page names one.
