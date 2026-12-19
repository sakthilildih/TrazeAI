# Finish the website: plan

> Old plan, kept for the record. On 19 December 2026 the drawn street was removed: the site now shows only real videos and pictures.

Seven steps. Each one is a separate, short session on **Opus 5.5, low effort**. All design decisions are made
below, so a step is mostly careful editing, not thinking.

## How to run it

1. Start a **new session** for each step. A long conversation is paid for again on every message.
2. Set the model to Opus 5.5 and the effort to **low**.
3. Paste this, the same text every time:

   > Read `/Users/sakthivelr/Desktop/TRAZEAI/web/PLAN.md`. Do the first step that is not ticked, and only that
   > step. Check it in the browser, tick it, commit and push. Then stop and tell me what changed.

4. Look at the page. If something is wrong, say what in one sentence, in the same session.

If step 2 comes out wrong twice, run that one step on medium. The others should not need it.

## Progress

Already done: landing page, control-room sidebar and top bar, buttons, dialogs, toasts, event rows, road-sign icons,
and a camera position for each of the six demo cameras.

- [x] **Step 1. Live page** (large): 3D camera view, new LED board
- [x] **Step 2. Evidence and review page** (largest): 3D evidence pictures, rider close-up, plate
- [x] **Step 3. Crash alerts, map, crash report** (medium): now calls the nearest ambulance
- [x] **Step 4. Cameras and calibration**: not needed, the page was removed on 18 December
- [x] **Step 5. Analytics and pedestrian charts**: not needed, the pages were removed on 18 December
- [x] **Step 6. Documents, accuracy, about, error pages** (small): "Insurance and FC" and Accuracy are done, About was removed
- [ ] **Step 7. Final check, README, clean up** (medium)

If time runs short before 20 December, do 1, 2, 3 and 7. Those are the pages shown in the demo.

---

## Rules for every step (for Claude)

**Work**
- Work in `/Users/sakthivelr/Desktop/TRAZEAI/web`. Read only the files the step names. Do not re-read the landing page.
- The look is settled. Do not redesign, do not add packages, do not download anything.
- Keep all logic, data, keyboard shortcuts and wording unless the step says otherwise.
- If something is unclear, take the simplest option that matches the landing page and mention it at the end.

**Use what exists**
- `components/ui/primitives.tsx`: `Button`, `StatusPill`, `Segmented`, `SelectField`, `StatTile`, `PlateText`,
  `ProvenanceBadge`, `Kbd`.
- `components/signs/RoadSign.tsx`: signs `helmet triple speed wrong-side phone crossing walker crash documents board`.
- `components/events/EventFeed.tsx`: `EventRow`. `components/led/LedMatrix.tsx`: `LedPanel`.
- Tailwind colours from `src/index.css`: `asphalt`, `marigold`, `signblue`, `fg`, `fg-2`, `fg-3`, `ink-0` to `ink-3`,
  `violation`, `warning`, `safe`, `info`, `sim`.

**Old colours to replace** (the old site was dark, the new one is light)

| Old | On a white page | On top of a picture |
| --- | --- | --- |
| `#5da9ff` | `#0b57c4` | `#0b57c4` with a white line under it |
| `#f7b23b` | `#b86e00` | `#ffc629` |
| `#ff6259`, `#ff8a80` | `#c41c28` | `#d9303a` |
| `#34d3a6` | `#0a7a49` | `#12a065` |
| `#bba2ff` | `#6a3fb5` | `#6a3fb5` |
| `accent-[#...]` | `accent-asphalt` | |
| `map-dark` | `map-calm` | |
| `text-fg` on a dark strip | | `text-white` |

**Honesty labels stay, word for word**: DEMO DATA, SIMULATED, DEMO VALUE, Pending evaluation, experimental,
"Synthetic road users drawn in the browser. Not real footage." Never invent a TRAZEAI result. Plates masked and faces
blurred by default. Plates never go in a URL. Write "instant public feedback", never "shame" or "insult".

**Style**: sentence case. No all-caps labels (except the honesty labels), no `→` in buttons, no middle dots between
facts, no monospace for ordinary text.

**Check**
- `npx tsc -b && npx eslint src` must print nothing.
- Start the site with `preview_start`, name `trazeai-web`. Look at each changed page at 1440×900 and 390×844.
  There must be no sideways scroll and no console errors. Two rounds of screenshots per page at most.

**Git**
- Run `git fetch` first. Stage only the files you changed, by name. Never `git add -A`: another session works in
  `training/` and `docs/`.
- One commit per separate change, short and plain, like a person wrote it. End with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Push straight to `main`.

---

## Step 1. Live page

**Files**: `src/pages/LivePage.tsx`, `src/components/video/VideoOverlayPlayer.tsx`, new
`src/components/cctv/CctvView.tsx`, `src/dev/stills.ts`, `src/components/led/BoardPolicyPanel.tsx`, `BoardLog.tsx`.
Example to copy from: `src/components/street/HeroStage.tsx`.

1. **Picture of the empty road.** In `src/dev/stills.ts` add to `PICTURES`:
   ```ts
   'cctv-empty': () => {
     setBoard(CALM)
     cast.clear()
     return shoot(1920, 1080, SIM_CAMERA, [0, SIM_CAMERA.y + 36, 0], 42, null)
   },
   ```
   Run `npm run stills` in the background, open `/stills.html?save&only=cctv-empty`, check that
   `src/assets/stills/cctv-empty.webp` exists, then stop that server.
2. **`CctvView.tsx`**: the 3D street, with the boxes on a second canvas on top.
   ```tsx
   const shown = useRef<{ r: StreetRenderer; led: LedContent } | null>(null)
   const frame = useCallback(({ renderer, dt, width, height, dpr }: StreetFrame) => {
     if (!paused) sim.step(dt)
     const k = width / 1920
     const cam = { ...SIM_CAMERA, focal: SIM_CAMERA.focal * k, cx: SIM_CAMERA.cx * k, cy: SIM_CAMERA.cy * k }
     cast.clear()
     for (const a of sim.agents) cast.agent(a, sim.t)
     cast.cricket(sim.t)
     if (shown.current?.r !== renderer || shown.current.led !== led) {
       renderer.setLed(led, sim.t, paused || shown.current?.r !== renderer)
       shown.current = { r: renderer, led }
     }
     renderer.draw({ cam, width, height, dpr, time: sim.t, look: DAYLIGHT,
       focus: [0, SIM_CAMERA.y + 36, 0], reach: 42, actors: cast.actors, contacts: cast.contacts })
     // then the same drawOverlay call as the old SimulationView, on the overlay canvas
   }, [sim, paused, led, cast])
   const status = useStreet(canvas, frame, { paused })
   ```
   - **Trap:** call `setLed` only when the message object changes. Calling it every frame with a photo cancels the
     wipe. So build the `LedContent` with `useMemo` in `LivePage`.
   - When paused, send `window.dispatchEvent(new Event('street-redraw'))` after `led` changes.
   - While loading, show `cctv-empty.webp` under the canvas.
   - When `status` is `'unsupported'`, show the old 2D view (next point).
3. **`VideoOverlayPlayer.tsx`**
   - Rename `SimulationView` to `FlatView`. It is now only the fallback without WebGL.
   - Replace all three `<RoadScene>` with `<img src={empty} alt="" ...>`, and the one in `CamerasPage.tsx:312`.
     Then delete `components/video/RoadScene.tsx` and `sim/roadGeometry.ts` if nothing else imports them.
   - Add a `led: LedContent` prop and pass it to `CctvView`.
   - The note beside SIMULATION is dark on black: make it white. Give the round 40 sign `shrink-0 aspect-square`,
     because it is squashed on phones.
4. **`LivePage.tsx`**
   - Replace `LedSign` and `BoardPhoto` with `LedPanel` at about 60% width. `photo` stays empty in this step, so
     the board shows its icon. Step 2 adds the photo. For footage, use `useImage(ledMsg.photo?.url ?? null)`.
   - Beside the board, a plain block titled "On the board now" with the plate setting, the photo setting, the
     DEMO VALUE badge and the same sentences as today's `caption`.
   - Feed offsets: `xl:top-[76px] xl:h-[calc(100vh-96px)]` becomes `xl:top-[97px] xl:h-[calc(100vh-121px)]`.
   - Put the colour legend on an `bg-asphalt` strip with white text, because its "Tracked" marker is white.
   - Adjust the `100vh-400px` width limit so camera, controls and board fit 1440×900 without scrolling.
5. `BoardPolicyPanel.tsx` lines 133, 168, 196: `accent-asphalt`. `BoardLog.tsx` lines 91 and 162: show the board text
   on a small `bg-asphalt` strip, because it is pale.
6. Delete `LedSign.tsx`, `LedBoard.tsx`, `BoardPhoto.tsx`. **Keep `font5x7.ts`**, the new board uses it.

**Done when**: traffic moves in 3D with boxes on it; the board in the picture and the board below say the same thing;
Pause stops the cars; "Stage a crash (demo)" shows the fall and then the red banner; the Footage tab still works.

## Step 2. Evidence and review page

**Files**: new `src/components/street/scenes.ts`, new `src/components/events/picture.ts`,
`src/components/events/EvidenceFrame.tsx`, `EventDetail.tsx`, `src/pages/ViolationsPage.tsx`, `LivePage.tsx`,
`src/dev/stills.ts`.

The evidence looks like a real e-challan: **one wide picture, a close-up of the riders, and the plate.**

```
┌──────────────────────────┬───────────┐
│ wide picture, 16:9       │ close-up  │   on a phone the two small
│ box + label on it        ├───────────┤   tiles go under the picture,
│                          │ TN 74 ••  │   side by side
└──────────────────────────┴───────────┘
```

1. **`scenes.ts`**: move `moment`, `fill`, `headsOf` and `boardPhoto` out of `src/dev/stills.ts`, taking the renderer
   and the `Cast` as arguments. `stills.ts` imports them back. The landing pictures must not change.
2. **`picture.ts`** (no React). One hidden `StreetRenderer` on a canvas that is never added to the page, made on first
   use; return `null` if it throws. Keep the last 24 pictures in a `Map`.
   - `widePicture(event)`, 1280×720. Faces are always blurred in this one.
     - Camera: `viewOf(event.camera_id)` from `components/cctv/views.ts`. Near-miss and fail-to-yield need the zebra,
       so use cam-04's view unless the camera is cam-01, cam-03 or cam-04.
     - Traffic: a `Simulation` as in `moment`, seeded with `hashString(event.id) % 997`. Move anyone within 7 m of the
       subject away.
     - Subject: `sim.addGuest(x, y)`, then `Object.assign` with `guest: false`, an id from the hash (colours follow the
       id), the kind, size and riders. Spots to start from, adjust by eye:

       | Camera | x | y | heading |
       | --- | --- | --- | --- |
       | cam-01 | -5.85 or -2.35 | 23 | 0 |
       | cam-02 | -2.35 | 60 | 0 |
       | cam-03 | 2.35 | 27 | π |
       | cam-04 | -2.35 | 22 | 0 |
       | cam-05 | -5.85 or -2.35 | 116 | 0 |
       | cam-06 | -2.35 | -38 | 0 |

     - Who is on it: move the logic from the top of today's `EvidenceFrame.tsx` (riders, bare seat, class, label).
       Wrong side: add π to the heading. Near-miss and fail-to-yield: vehicle at y 12.5 and a person on the zebra at
       y 18. Crash: copy the `crash` picture in `stills.ts`.
     - Crop around the subject:
       ```ts
       const [x1, y1, x2, y2] = sim.bboxOf(agent, cam)!
       const s = Math.min((0.46 * 720) / (y2 - y1), (0.6 * 1280) / (x2 - x1))
       const view = { ...cam, focal: cam.focal * s,
         cx: 640 + (cam.cx - (x1 + x2) / 2) * s, cy: 375 + (cam.cy - (y1 + y2) / 2) * s }
       ```
     - Draw with `renderer.snap(...)`, blur every head with `blurHeads`, then draw the box and a solid label by hand
       on the 2D canvas. **Trap:** do not use `sim.frame()` for this, it skips everything before y 6.
   - `riderPicture(event, { size, blurred })`: the front close-up, `boardPhoto` with the event's riders and helmets and
     `personOf(id, i)` instead of `LEADS`. Two-wheelers only, otherwise `null`.
   - `rememberMoment(eventId, agents, agentId, time)`: keeps `structuredClone(sim.agents)` for the last 60 live events.
     When an event has one, `widePicture` uses those agents with cam-01 instead of building a scene. Then the evidence
     shows exactly what the live view showed.
3. **`EvidenceFrame.tsx`**: same name and props, new body with the layout above. Draw after the first paint, with a
   grey box until then. The close-up follows `revealed`. The plate tile is `PlateText`, large. Keep the words
   "Illustration, not a real snapshot", the camera name and the time. Without WebGL show the event's road sign and
   "This browser cannot draw the picture. The details below are complete."
4. **`LivePage.tsx`**: call `rememberMoment` in the `sim.on` handler, before `boardEvent`. Find the event by
   `ledMsg.photo.event_id` and put `riderPicture(event, { size: 184, blurred: faces === 'blurred' })` in the board's
   `photo`.
5. **`EventDetail.tsx`**: a prop `inDialog` that adds `pr-12` to the header, so the close button stops covering the
   status; set it in `EventFeed.tsx:137` and `PedestrianPage.tsx:426`. Lines 83 and 125: `accent-asphalt`. The
   "Plate and faces blurred" tag: white text. The "Revealed" tag: `bg-marigold text-asphalt`.
6. **`ViolationsPage.tsx`**: the height becomes `lg:h-[calc(100vh-121px)]` and the columns start at `lg`. Below `lg`
   the list is at most 46vh high with the detail under it, and choosing a row scrolls to the detail. Replace `QueueRow`
   with `EventRow`. Hide the J/K hint on small screens.

**Done when**: every event type shows the right thing (count of riders, bare head, phone, wrong direction, person on
the zebra, fall); Reveal clears the close-up and plate, and they blur again by themselves; J, K, V, A and R still work;
the board shows a small photo for a violation.

## Step 3. Crash alerts, map, crash report

**Files**: `src/pages/CrashPage.tsx`, `src/components/crash/CrashMap.tsx`, `src/pages/CrashReportPage.tsx`.

1. `CrashMap.tsx`: line 67 `map-calm`. Line 93 route `#0b57c4`, weight 5, with a white line of weight 9 under it.
2. `CrashPage.tsx`
   - Line 44 timeline: five columns only from `md`. Below that a vertical list with a line joining the dots.
   - Line 161 `grid-cols-3` becomes `grid-cols-2 sm:grid-cols-3`. Line 282 is fine.
   - Line 93 hospital sign: `border-signblue`. Line 232: `accent-asphalt`.
   - The picture comes from step 2. "Dispatch" is the one large red button; every other button is secondary.
   - With no alert: the crash road sign, one sentence, and a button to the live page.
3. `CrashReportPage.tsx`: lighter shadow on the sheet, `px-5 sm:px-12`, line 72 `grid-cols-2 sm:grid-cols-4
   print:grid-cols-4`, line 98 and 170 one column on phones. Logo and a thin `kerb` strip at the top. The print view
   must still hide the sidebar and buttons.

**Done when**: stage a crash on the live page, open the alert, see the route on a light map, dispatch, open the report.

## Step 4. Cameras and calibration

**Files**: `src/pages/CamerasPage.tsx`, `src/components/events/picture.ts`.

1. `cameraPicture(cameraId)` in `picture.ts`: `viewOf(cameraId)` with some traffic, 480×270, no boxes. Show it on each
   `CameraCard`. The camera in maintenance gets the picture in grey.
2. Everything drawn over the frame (lines 17, 149, 342 to 385) uses the "on top of a picture" colours from the table.
   Draw each line twice, white and wider underneath, so it reads on the light road.
3. The handles A to D are at least 44 px to touch. Below `xl` the cards are a sideways-scrolling row on top.
4. Keep `font-mono` only in `MatrixView`.

**Done when**: drag a handle with mouse and arrow keys, measure a distance, draw a zone, save.

## Step 5. Analytics and pedestrian charts

**Files**: `src/lib/chartTheme.ts`, `src/pages/AnalyticsPage.tsx`, `src/pages/PedestrianPage.tsx`,
`src/components/charts/*`. Load the `dataviz` skill first and run its colour check on these values:

```ts
export const CHART = {
  grid: '#e2e6ec', axis: '#c3c9d3', text: '#4a515e', textStrong: '#20242b',
  info: '#0b57c4', safe: '#0a7a49', serious: '#c41c28', moderate: '#b86e00', neutral: '#7b8494', surface: '#ffffff',
} as const
```

(Contrast on white was measured: 3.8 to 15.6, all above the 3.0 that marks need.)

1. Both pages: the row of four figures becomes `grid-cols-2 xl:grid-cols-4`. Wide tables scroll inside their own box.
2. `AnalyticsPage.tsx`: line 25 `map-calm`; markers around line 37 `#c41c28` with a white edge. The bar rows at lines
   178 and 339 need a narrower first column on phones.
3. `PedestrianPage.tsx`: the plan of the crossing stays dark, because a road is dark, so keep the heat colours. Road
   `#2f343d`, footpath and median `#cfd4dc`, text outside the road `#4a515e`. Gauge track `#e2e6ec`.

**Done when**: every chart reads on white, its Table view works, and DEMO DATA is on every chart.

## Step 6. Documents, accuracy, about, error pages

1. `DocumentsPage.tsx`: the plate box (line 65) looks like a number plate: white, thick dark edge, blue strip on the
   left, narrow Archivo instead of mono. The list stacks on phones. Keep SIMULATED.
2. `AccuracyPage.tsx`: replace the box with a coloured left edge (line 13) by a marigold block that says "Pending
   evaluation". Line 94: `sm:grid-cols-2 xl:grid-cols-3`. The table scrolls inside its box. No mono for module names.
3. `AboutPage.tsx`: no mono for codes, except the version and the address. Line 144: name only the typefaces in use.
   Do not change the wording of the prior-work section.
4. `SystemPages.tsx`: the page-not-found screen uses a road sign and one button, "Open control room".

## Step 7. Final check, README, clean up

1. This must print nothing:
   ```bash
   grep -rnE "map-dark|accent-\[#|RoadScene|LedSign|#5da9ff|#f7b23b|#ff6259|#ff8a80|#bba2ff|#34d3a6" src --include="*.ts" --include="*.tsx"
   ```
2. Look at every page at 1440×900, 820×1180 and 390×844. Include the red crash banner, toasts and the phone menu.
3. Keyboard only: skip link, sidebar, live page, review shortcuts. Closing a dialog returns focus to where it was.
4. Reduced motion: the landing street is still and the live view starts paused.
5. No WebGL: throw an error at the top of the `StreetRenderer` constructor for a moment, look at `/`, `/app/live` and
   `/app/violations`, then undo it.
6. Landing page, three small things to look at again: the Approve and Reject buttons on a phone, how "two-thirds"
   wraps, and the hand-over from the first picture to the live street.
7. `npm run build` and `npm run lint` pass. Remove the unused `@fontsource-variable/atkinson-hyperlegible-next`.
8. Update `README.md`: fonts, visuals (3D street, drawn in code), the stills tool, page list.
9. Delete this file. Push.
10. Ask the owner to check the Tamil on the signs: தலைக்கவசம் உயிர்க்கவசம், டீ கடை, மருந்தகம், பேக்கரி, பள்ளி.
