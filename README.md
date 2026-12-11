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
| `test/` | Tests that run the built page against the server code with stand-ins for the browser and Google services. |
| `tools/build.py` | Puts `src/` together into `index.html`. |
| `tools/screens.py` | Draws the main screens with sample data; can compare two versions. |
| `CLAUDE.md` | How to change, check, publish and roll back (in Japanese). |

## Changing something

```
python3 tools/build.py
node test/app.test.js
node test/sw.test.js
```

Edit files under `src/`, build, run both tests, then commit `src/` and the rebuilt `index.html` together.

The app is shipped as a single file so that the copy saved on a phone is always one consistent version.
If `server/Code.gs` changes, the same change has to be made in the Apps Script project and deployed there as a new version.
