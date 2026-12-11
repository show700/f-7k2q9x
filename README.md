# f-7k2q9x

A small two-person list app. The phone loads one file, `index.html`.

## Layout

| Path | What it is |
|---|---|
| `index.html` | The built app. Do not edit by hand; it is generated from `src/`. |
| `src/index.template.html` | Page markup, with markers where the styles and script go. |
| `src/app.css`, `src/js/*.js` | Styles and behaviour (the scripts are joined in name order). |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | Offline copy, install metadata, icons. |
| `server/Code.gs` | Reference copy of the spreadsheet-side code. The live copy runs in Apps Script; the password is set only there. |
| `test/` | Behaviour tests (the built page against the server code, with stand-ins for the browser and Google services) and a real-browser test of layout and taps. |
| `tools/build.py` | Puts `src/` together into `index.html`. |
| `tools/lint.js`, `tools/server.py` | Static check; keeping the server copy and the deployed version in step. |
| `tools/screens.py` | Draws the main screens with sample data; can compare two versions. |
| `CLAUDE.md` | How to change, check, publish and roll back (in Japanese). |

## Changing something

```
npm install      # once: the development tools (nothing from here ships in the app)
npm run check    # build check, formatting, static check, server copy, behaviour tests, real-browser test
```

Edit files under `src/`, then `npm run format && npm run build && npm run check`, and commit `src/` and the
rebuilt `index.html` together. New behaviour tests go in `test/cases/` (one file per feature, each from a clean start).

The app is shipped as a single file so that the copy saved on a phone is always one consistent version.
If `server/Code.gs` changes, the same change has to be deployed in the Apps Script project first
(`python3 tools/server.py patch`, then `deployed <version>`); `npm run check` fails until that is recorded.
`CLAUDE.md` has the full guide.
