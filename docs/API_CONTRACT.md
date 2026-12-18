# TRAZEAI API contract, v1

What the web dashboard expects from the TRAZEAI server (FastAPI). The TypeScript types in
`web/src/api/types.ts` are the source of truth; this file is the prose version, and the two must stay in step.

The dashboard runs in one of two modes, chosen by one environment variable:

| `VITE_API_URL` | Mode | What happens |
| --- | --- | --- |
| empty (default) | mock | A built-in generator in the browser answers every call below and drives the live stream. Every screen shows DEMO DATA. Nothing is stored: a page reload resets it. |
| e.g. `http://localhost:8000` | live | REST calls go to `{VITE_API_URL}/api/...`; the stream connects to `ws(s)://.../ws/events`. |

## 1. Conventions

- **Format.** JSON in, JSON out, `Content-Type: application/json`.
- **Times.** ISO-8601 with offset, India time: `2026-12-15T09:41:07+05:30`. Dates are `YYYY-MM-DD`. Crash
  `detected_at` and `alerted_at` carry milliseconds (`...T09:41:07.412+05:30`), because the 5 s alert target is
  measured between them.
- **Geometry.** Image coordinates are source-frame pixels (origin top left). Ground coordinates are metres on the
  camera's calibrated ground plane. Map positions are WGS84 `lat`, `lon`.
- **Ids** are opaque strings (for example `evt_...` for events, `cam-01` for cameras, `led-01` for boards).
- **Errors.** A non-2xx status with `{"detail": "human-readable reason"}`. Statuses used: 400 bad input, 401 no
  token, 403 role or privacy rule refuses it, 404 unknown id, 409 wrong state (for example reviewing an event that
  needs no review).
- **Auth.** If the server issues a bearer token, the dashboard sends `Authorization: Bearer <token>` and keeps the
  token in `sessionStorage["trazeai.token"]`. Roles: `viewer`, `reviewer`, `operator`, `supervisor`, plus `system`
  for entries the engine writes itself.
- **Demo flags.** Anything produced from simulated data says so: `demo: true`, `simulated: true`, or
  `source: "simulated_vahan"`. The dashboard shows these as labels and never hides them.

## 2. Privacy rules the server enforces

These are rules on the server, not just the UI.

1. **Plates are masked by default.** List and detail responses carry only `plate.masked` (state and RTO district,
   the rest masked: `"TN 74 •• ••••"`). `plate.text` is filled in only by the reveal endpoint.
2. **Media is blurred by default.** `evidence.*_url` always point at media with faces and plates blurred
   (`evidence.blurred` is always `true`). Unblurred media comes only from reveal, as short-lived URLs (60 s).
3. **Reveal needs a role and a reason** (reviewer or above), and every reveal writes an audit entry.
4. **No personal data in URLs.** Plates are sent in request bodies (`POST /api/documents/lookup`), never in a
   path or query string, so they stay out of server logs and browser history.
5. **Public sample footage is always masked.** When `camera.stream.public_sample` is `true` (stock or dataset
   clips with real people in them), faces and plates are masked in the UI and on the LED board whatever the board
   policy says, reveal returns 403, and every board display from that camera carries
   `override: "public_sample_footage"` with `plate: "masked"`.
6. **No face recognition**, and no tracking of people across cameras. Track ids are per camera.

## 3. Endpoints

| Method | Path | Body or query | Returns |
| --- | --- | --- | --- |
| GET | `/api/health` | | `{version, mode}` |
| GET | `/api/cameras` | | `Camera[]` |
| PUT | `/api/cameras/{id}/calibration` | `Calibration` | `Camera` |
| PUT | `/api/cameras/{id}/zones` | `{zones: Zone[]}` | `Camera` |
| GET | `/api/events` | `type`, `camera_id`, `status`, `since`, `limit` | `TrazeEvent[]`, newest first |
| GET | `/api/events/{id}` | | `TrazeEvent` |
| POST | `/api/events/{id}/review` | `{decision: "approve" \| "reject", reason?}` | `TrazeEvent` |
| POST | `/api/events/{id}/reveal` | `{reason}` | `RevealResult` |
| POST | `/api/events/{id}/reblur` | `{}` | `AuditEntry` |
| GET | `/api/audit` | `event_id`, `limit` | `AuditEntry[]` |
| POST | `/api/crashes/{id}/acknowledge` | `{}` | `CrashEvent` |
| POST | `/api/crashes/{id}/dispatch` | `{targets: ("108" \| "112" \| "police")[]}` | `CrashEvent` |
| GET | `/api/crashes/{id}/report` | | `CrashReport` |
| GET | `/api/hospitals/nearest` | `lat`, `lon`, `limit` (default 3) | `NearestHospital[]` |
| GET | `/api/analytics` | `days` (7, 14 or 30), `camera_id` | `AnalyticsSummary` |
| GET | `/api/pedestrian` | `camera_id`, `days` | `PedestrianSummary` |
| GET | `/api/documents` | `status=flagged` | `DocumentCheck[]` |
| POST | `/api/documents/lookup` | `{plate}` | `DocumentCheck` |
| GET | `/api/accuracy` | | `AccuracyRow[]` |
| GET | `/api/led/{board_id}` | | `LedMessage` (what the board shows now) |
| GET | `/api/led/{board_id}/policy` | | `BoardPolicy` |
| PUT | `/api/led/{board_id}/policy` | `BoardPolicy` | `BoardPolicy` |
| GET | `/api/led/{board_id}/displays` | `limit` | `BoardDisplay[]`, newest first |
| POST | `/api/led/displays/{display_id}/retract` | `{reason: "false_alarm"}` | `BoardDisplay` |
| WS | `/ws/events` | | `StreamMessage` frames |

List query values that take several items are comma-joined: `?type=no_helmet,triple_riding&status=pending`.

## 4. Cameras, calibration and zones

`Camera`: `id`, `name`, `lat`, `lon`, `status` (`online` / `offline` / `maintenance`), `scene` (short
description), `stream` (`kind`: `rtsp` or `file`, `label`, `public_sample?`), `frame` (`width`, `height`,
`fps`), `speed_limit_kmh`, `calibration` (or `null`), `zones`, `led_board_id` (or `null`).

Demo builds name cameras "Demo Camera 01" to "Demo Camera 06" so nothing implies a real installation.

**Calibration** (four-point, `method: "rectangle"`):

- `image_points`: A, B, C, D in image pixels, in order around a rectangle painted on the road.
- `ground_points`: the same corners in metres, `A=(0,0)`, `B=(w,0)`, `C=(w,l)`, `D=(0,l)`; `w` runs across the
  road, `l` along it.
- `homography`: 9 numbers, row-major, image pixels to ground metres, `h33 = 1`.
- The server recomputes the homography from the points and rejects (400) a degenerate quadrilateral (three
  points in a line, or crossing edges).

**Zones**: `{id, kind, label, points}`. `crossing` and `waiting` are polygons of three or more image points;
`direction` is a two-point arrow `[tail, head]` for the allowed direction of travel (used by wrong-side
detection).

## 5. Events

Every event has the same envelope:

| Field | Meaning |
| --- | --- |
| `id`, `type`, `camera_id` | |
| `ts` | Time of the decision (end of the voting window). |
| `confidence` | Track-level confidence, 0 to 1. |
| `track_id` | Per-camera track id, or `null`. |
| `vehicle` | `{cls, plate}` or `null`. `plate` is `{masked, text?, read_confidence, frames_voted}`. |
| `votes` | `{frames, agreeing}`. Decisions are made per track over many frames, never from one frame. |
| `evidence` | `{snapshot_url, clip_url, plate_crop_url, blurred: true}`. |
| `review` | `{status, by?, at?, reason?}`; `status` is `pending`, `approved`, `rejected` or `not_required`. |
| `documents` | `DocumentCheck` for the vehicle, or `null`. |
| `audit` | `AuditEntry[]` for this event, oldest first. |
| `details` | Type-specific, below. |

| `type` | `details` | Review |
| --- | --- | --- |
| `no_helmet` | `seat` (`rider`, `pillion1`, `pillion2`), `helmet_state` (`no_helmet`, `improper`), `riders_on_vehicle` | pending |
| `triple_riding` | `riders`, `min_frames` | pending |
| `overspeed` | `speed_kmh`, `limit_kmh`, `led_message` | not_required (feedback on the board, not a fine) |
| `wrong_side` | `distance_m`, `zone_id`, `heading_error_deg` | pending |
| `phone_use` | `experimental: true`, `cues` (three booleans) | pending, always |
| `near_miss` | `pet_s`, `min_ttc_s`, `severity`, `vehicle_cls`, `crossing_zone_id`, `speed_kmh` | not_required (for engineers) |
| `fail_to_yield` | `crossing_zone_id`, `pedestrian_state`, `speed_kmh`, `slowed` | not_required (for engineers) |
| `crash` | see section 6 | not_required |
| `document_expired` | `simulated`, `expired` (document kinds) | pending |

**Review.** `POST /review` on an event whose status is `not_required` returns 409. Approving or rejecting writes
an audit entry. After an approval the server applies the graduated response from the camera's board policy
(section 9): `board_sms` adds an `sms_warning` audit entry and `board_sms_echallan` adds `sms_warning` and
`echallan`. With `escalate_repeat_offenders`, a plate that already has an approved violation moves up one
level. In every demo build these steps are simulated: the audit note says nothing was sent or issued.

**Reveal.** `POST /reveal` with a reason returns `RevealResult`: the event with `vehicle.plate.text` filled in,
`media` (`snapshot_url`, `plate_crop_url`, `expires_at` 60 s ahead) and the `audit` entry it wrote. It returns
403 for public sample footage. `POST /reblur` records that the reviewer blurred it again.

**Audit actions**: `created`, `revealed`, `reblurred`, `approved`, `rejected`, `acknowledged`, `dispatched`,
`report_generated`, `board_displayed`, `board_retracted`, `sms_warning`, `echallan`. Each entry has `id`, `at`,
`actor`, `role`, `action`, `event_id`, `note?`.

## 6. Crash alerts

`details` for `type: "crash"`:

- `score`: fused crash score 0 to 1.
- `signals`: `{kind, value, fired}` for `sudden_stop`, `stillness`, `track_collision`, `fallen_two_wheeler`,
  `person_down`, `crowd_forming`, `traffic_diverting`, `video_classifier`. No single signal raises an alert.
- `detected_at`, `alerted_at` (target: alert within 5 s of detection), `location`, `persons_down`.
- `vehicles`: `{track_id, cls, plate, documents}` for each vehicle involved.
- `alert`: `{status, acknowledged_at?, acknowledged_by?, report_generated_at?}`; `status` moves
  `new` → `acknowledged` → `dispatched` → `closed`.
- `dispatch`: `{target, channel, at, simulated: true, status}` records. No real 108, 112 or police integration
  exists; every record is simulated.

`GET /api/crashes/{id}/report` returns `CrashReport` (`id`, `generated_at`, `generated_by`, `event`, `camera`,
`hospitals`, `simulated_services`, `demo`). The first request writes a `report_generated` audit entry. The
dashboard renders it as a printable page.

`GET /api/hospitals/nearest` returns hospitals with a `route` (`distance_km`, `duration_min`, `geometry` as
`[lat, lon]` pairs, `source`). `source` is `osrm` when a road route was computed and `straight_line` otherwise
(straight-line distance x 1.35 at 28 km/h, an estimate). The demo hospitals are invented.

## 7. Analytics and pedestrian safety

`AnalyticsSummary`: `generated_at`, `days`, `camera_id` (or `null` for all cameras), `riders_counted`,
`helmeted_riders`, `compliance_daily` (`{date, riders, helmeted}`), `speed_limit_kmh`, `speed_histogram`
(`{from_kmh, to_kmh, count}`), `peak_hours` (`{hour, events}`), `hotspots` (`{camera_id, events}`), `by_type`
(`{type, count}`).

`PedestrianSummary`:

- `thresholds`: `pet_serious_s` (1.0), `pet_moderate_s` (2.0), `ttc_serious_s`, `ttc_moderate_s`.
- `crossings_observed`; `yield`: `{opportunities, yielded}` (drivers who had to give way and whether they did,
  Regulation 39(1)).
- `pet_histogram`: `{from_s, to_s, count}`.
- `heatmap`: `{cols, rows, cell_m, x0_m, y0_m, values}`. Square cells of `cell_m` metres on the calibrated
  ground plane. Columns run across the road starting at `x0_m`; rows run along the road starting at `y0_m`, row 0
  nearest the camera. `values` is row-major, `cols * rows` long. The demo uses 16 x 14 one-metre cells from
  `x0_m = -8`, `y0_m = 11`.
- `near_misses`: `NearMissEvent[]`; `by_hour`: `{hour, serious, moderate}`.

These are for road engineers, not fines.

## 8. Documents (simulated Vahan) and accuracy

`DocumentCheck`: `source` (`simulated_vahan` in every demo build, `vahan` only with real access), `simulated`,
`checked_at`, `plate_masked`, `vehicle_cls`, `documents` (`{kind, valid_until, status}` for `insurance`,
`registration_fitness`, `puc`; `status` is `valid`, `expiring`, `expired` or `unknown`).

`POST /api/documents/lookup` takes `{plate}` in the body and returns one `DocumentCheck`. The response carries
only the masked plate.

`AccuracyRow`: `module`, `name`, `dataset`, `metric`, `target`, `status` (`pending` or `reported`), `day`,
`night`, `test_set_size`, `notes?`. `day`, `night` and `test_set_size` stay `null` until the evaluation is run;
they are never estimated or invented.

## 9. LED board

**Message.** `LedMessage`: `board_id`, `lines` (text, line by line), `tone` (`red`, `amber`, `green`), `kind`
(`violation`, `speed`, `yield`, `hazard`, `nudge`, `idle`), `event_id?`, `demo?` (numbers on the board come from
demo data), `photo?` (`{event_id?, url?, faces: "blurred" | "visible"}`), `display_id?`.

**Policy.** `BoardPolicy`, one per board, editable by a supervisor:

| Field | Default | Meaning |
| --- | --- | --- |
| `plate` | `partial` | `full` (`TN 74 AB 3597`), `partial` (`TN 74 •• 3597`) or `hidden`. |
| `photo` | `faces_blurred` | `off`, `faces_blurred` or `faces_visible`. `faces_visible` is a police policy decision and is never the default. |
| `require_confirmation` | `true` | Show only after track-level voting passes the next three checks. |
| `min_vote_frames` | 10 | Frames that must have voted. |
| `min_confidence` | 0.8 | Track-level confidence needed. Also, at least 75% of voting frames must agree. |
| `display_seconds` | 8 | How long each violation stays on the board. |
| `queue_limit` | 3 | Violations waiting to be shown; older ones are dropped beyond this. |
| `response_mode` | `board_only` | `board_only`, `board_sms` or `board_sms_echallan`, applied after a reviewer approves. Fines are optional. |
| `escalate_repeat_offenders` | `false` | A repeat plate moves up one response level. |
| `updated_at`, `updated_by` | | Set by the server. |

**Display log.** The server writes a `BoardDisplay` every time it shows a message, or holds one back, and pushes
it on the stream as `board.display`. Fields: `id`, `board_id`, `camera_id`, `event_id`, `at`, `status` (`shown`,
`held` or `retracted`), `lines` (exactly what the board showed), `tone`, `kind`, `plate` and `photo` (the
effective modes after every override; `plate` may be `masked`), `override?` (`public_sample_footage`),
`held_reason?`, `retracted?` (`{at, by, reason: "false_alarm"}`), `demo`. A shown display also adds a
`board_displayed` audit entry to its event.

**Retract.** `POST /api/led/displays/{id}/retract` marks the display a false alarm, clears it from the board if it
is still showing, writes a `board_retracted` audit entry and pushes the updated display. The dashboard counts
retracted displays as false displays.

## 10. Live stream

`/ws/events` sends JSON frames of the form `{kind, data}`:

| `kind` | `data` |
| --- | --- |
| `event.created` | `TrazeEvent` |
| `event.updated` | `TrazeEvent` (after a review, reveal, acknowledgement, dispatch or report) |
| `led.message` | `LedMessage` |
| `board.display` | `BoardDisplay` (new or updated) |
| `camera.status` | `{camera_id, status}` |
| `heartbeat` | `{at}`, at least every 15 s |

The client reconnects with exponential back-off (0.5 s doubling, capped at 15 s) and ignores frames it cannot
parse.

## 11. Detections file (video overlay)

The Live page draws boxes over a video from a detections file. The engine (`engine/run.py`) writes one for each road
video to `web/public/footage/<clip>/detections.json`, next to the video and the evidence pictures:

```json
{
  "schema": "trazeai.detections/v1",
  "camera_id": "clip-mumbai",
  "simulated": false,
  "made_at": "2026-12-18T23:11:34+0530",
  "source": {
    "name": "Mumbai highway", "width": 1920, "height": 1080, "fps": 30, "duration_s": 34.1,
    "masked": true, "place": "Mumbai, India", "credit": "...", "page": "https://...", "licence": "...", "speed_limit_kmh": 40
  },
  "frames": [
    {
      "t": 0.04,
      "objects": [
        {
          "track_id": 12,
          "cls": "two_wheeler",
          "bbox": [810, 520, 905, 700],
          "conf": 0.91,
          "speed_kmh": 38.5,
          "riders": [{ "seat": "rider", "helmet": "helmet" }, { "seat": "pillion1", "helmet": "no_helmet" }],
          "flags": ["no_helmet"],
          "vote": { "frames": 6, "agreeing": 5, "needed": 10 },
          "event_ids": [],
          "privacy_boxes": [[842, 522, 870, 552], [835, 672, 880, 690]]
        }
      ]
    }
  ],
  "events": [
    {
      "id": "mumbai-147-triple_riding",
      "type": "triple_riding",
      "t": 21.9,
      "track_id": 147,
      "cls": "two_wheeler",
      "confidence": 0.59,
      "votes": { "frames": 10, "agreeing": 8 },
      "details": { "riders": 3, "min_frames": 10 },
      "picture": "147-triple_riding.jpg",
      "close_up": "147-triple_riding-near.jpg",
      "board": "147-triple_riding-board.jpg",
      "box": [0.46, 0.41, 0.54, 0.65]
    }
  ]
}
```

- `t` is seconds from the start of the video; boxes are `[x1, y1, x2, y2]` in source pixels.
- `cls` is a vehicle class or `person`. `flags` drive the box colour: `no_helmet`, `triple_riding`, `wrong_side`,
  `phone_use` and `crash_candidate` are red; `overspeed`, `near_miss` and `fail_to_yield` amber; `compliant` teal.
- `privacy_boxes` are face and plate regions in source pixels. The dashboard pixelates them.
- `source.masked: true` means that faces and plates are already blurred inside the video and the pictures, so no
  `privacy_boxes` are needed.
- `events` are the violations the engine decided on, in order. `details` are the same as in section 3. `picture`,
  `close_up` and `board` are files in the same folder: the scene, the vehicle, and a small one for the LED board.
  `box` is the vehicle in `picture`, as parts of its width and height.

## 12. Simulated in every demo build

The Vahan document check, 108 / 112 / police dispatch, the SMS warning and e-challan steps, and the hospital list.
Each is labelled SIMULATED wherever it appears, and `CrashReport.simulated_services` lists them.

## 13. Versioning

This is v1. Additive changes (new optional fields, new event types, new stream kinds) keep v1; the dashboard
ignores fields it does not know. Removing or renaming a field needs v2 under `/api/v2`.
