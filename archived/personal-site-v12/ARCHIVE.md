# Version 12 archive

The ASCII desk: v11's 3D desk redrawn in text characters, where each object opens part of the site.
It was built as a prototype in December 2026 and never deployed. The site that was live as v12 at the
time carries on at the repository root as v13.

Self-contained, with no build step. Serve this directory and open it (pages are fetched, so opening
`index.html` straight from disk won't work):

```sh
python3 -m http.server 4173
```

`data.js` and `pages/` hold the posts, notes and projects as they were on 30 December 2026.
`build_data.py` and `build_pages.py` made them, using the site builder at the repository root.

This archive is not included in the active GitHub Pages artifact.
