# TRAZEAI web

The public project page and the control-room dashboard for TRAZEAI, a road-safety system that runs on ordinary CCTV.
Entry for the CoERS IIT Madras Road Safety Hackathon 2027, Theme 02.

Built with Vite, React 19, TypeScript, Tailwind CSS 4, React Router, react-leaflet (OpenStreetMap tiles) and lucide
icons. Fonts are self-hosted through @fontsource. Every visual is drawn with CSS, SVG or canvas; the app downloads
no images, video or fonts from other sites.

## Run it

```sh
cd web
npm install
npm run dev          # http://localhost:5173
```

From the repository root, `.claude/launch.json` starts the same dev server as `trazeai-web`.

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload. |
| `npm run build` | Type-checks, then builds to `dist/`. |
| `npm run preview` | Serves the built `dist/`. |
| `npm run lint` | ESLint, including the React Compiler and hooks rules. |

## Mock and live modes

With no configuration the dashboard runs on a **built-in mock generator** in the browser. It answers every API call,
streams new events every few seconds, and resets on page reload. Every screen then shows a DEMO DATA indicator.

To use the real server, copy `.env.example` to `.env.local` and set `VITE_API_URL`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | empty (mock) | Base URL of the TRAZEAI server. REST under `/api`, stream at `/ws/events`. |
| `VITE_OSRM_URL` | empty | OSRM server for other road routes. The demo places have stored routes in `src/api/mock/roads.json` (© OpenStreetMap contributors). |

The API, the event types, the privacy rules and the detections file format are in
[`docs/API_CONTRACT.md`](../docs/API_CONTRACT.md). The TypeScript types in `src/api/types.ts` are the source of truth.

## Pages

| Route | Page |
| --- | --- |
| `/` | Project page: the problem (cited figures only), what it does, how it works, the LED board, crash response, privacy, cost, data credits, prior-work disclosure. |
| `/app/live` | A real road video with what the engine found in it. Under it the LED board with its photo panel, the board policy, the display log with retraction, and live counters. |
| `/board/led-01` | The LED board alone, for a second window or a monitor. It follows the Live page open in the same browser. |
| `/app/violations` | Real pictures of every violation, each one can be tested. Second tab: the review queue, where an officer approves or rejects. |
| `/app/test` | Upload a photo. Our own models run in the browser (ONNX Runtime Web, MIT) and show the violations, the number plate, the papers (simulated) and the fine. Samples: `public/samples`, made by `training/samples.py`. Models: `public/vision`, made by `training/to_web.py`. |
| `/app/crash` | Our crash model runs on real pictures in the browser. When it finds a crash, TRAZEAI calls the nearest ambulance by itself (simulated) and sends it the location; the map shows it drive along real roads to the crash and on to the trauma centre. Also who pays the hospital, signals and audit trail. |
| `/app/crash/:id/report` | Printable crash report (print or save as PDF). |
| `/app/architecture` | Technical flow diagram: the 9 models, the rules with their limits, and the steps of each check. |
| `/app/documents` | Insurance and FC: type a plate, see insurance, fitness certificate and pollution certificate. Simulated Vahan with made-up records. |
| `/app/accuracy` | What our own tests found, good and bad. The helmet and triple riding numbers come from `training/test_rules.py`. |

Keyboard in the review queue: `J` / `K` next and previous, `V` reveal (logged), `A` approve, `R` reject with a reason,
`Esc` closes a dialog.

## Honesty labels

- **DEMO DATA**: shown in the top bar of every dashboard page while the mock generator runs, and on every chart and
  panel that uses generated data.
- **SIMULATED**: the Vahan document check, 108 / 112 / police dispatch, SMS warnings, e-challans and the hospital list.
  None of them is connected to a real service.
- **DEMO VALUE**: a number shown on the LED board that comes from demo data (for example the helmet rate).
- **Pending evaluation**: the Accuracy page shows no numbers until a test has been run.
- Cameras are named "Demo Camera 01" to "06", and places and hospitals are invented.
- The project page uses only cited figures from the requirements document, and states that TRAZEAI is not
  affiliated with or endorsed by any police force or government body.

## Privacy in the UI

- Plates are masked everywhere ("TN 74 •• ••••") until a reviewer reveals one, with a reason, for 60 seconds. Every
  reveal is logged.
- Evidence is blurred by default. The LED board shows a partly masked plate and blurs faces by default; showing
  faces is a police policy setting with a warning.
- On public sample footage, faces and plates are always masked, on screen and on the board, whatever the policy
  says.
- Plates are never put in a URL.

## Adding things

- **A road video.** Describe it in `../engine/clips.json`, run `../engine/run.py`, and add it to `CLIPS` in
  `src/lib/clips.ts`. The engine writes everything the site needs to `public/footage/`. See
  [`../engine/README.md`](../engine/README.md).
- **The SP recognition image.** Put one `.jpg`, `.png` or `.webp` file in `src/assets/recognition/`. It appears on the
  project page beside the prior-work disclosure, with a caption saying it recognises the builder's earlier team
  project, not TRAZEAI. With no file there, nothing is shown.

## Map tiles

Maps use the standard OpenStreetMap tile server, with attribution on every map. That is fine for a demo; for a
deployment or heavy use, follow the OpenStreetMap tile usage policy and use a tile provider or your own tile server.

## Code layout

```
src/
  api/          types.ts (the contract), client interface, HTTP + WebSocket client, mock generator
  components/   ui primitives, shell, video overlay, LED board, events, charts, crash map, page content
  content/      project page copy, cited sources, datasets
  lib/          formatting, homography, scene camera model, LED controller, board policy, hooks
  pages/        one file per route
  vision/       runs our models on one photo, in a web worker
  store/        event, camera, board and toast stores
```
