# TRAZEAI: Data and Demo Plan

**Status:** research only. Nothing has been downloaded, no account was created, no terms were accepted and no model was trained.
**Written:** 15 Dec 2026. **Submission deadline:** 20 Dec 2026 (5 days), so the plan below is triaged for that date.
**Scope:** the demo footage, datasets, models, training, evaluation and downloads for PRD §5, §7, §10 and §11.

**Conventions**
- `[S12]` points to the numbered list in §9 Sources.
- "unverified" means the claim could not be checked on a primary page in this session. Re-check it before you rely on it.
- Sizes are only those published by the source. "n/p" means not published.
- The statements about licences summarise what each page says. They are not legal advice.

---

## 1. Executive summary

### What the research found

1. **No public video of Indian CCTV is licence-clean, labelled and long enough.**
   - UVH-26 [S3] and BMD-45 [S7] are the best Indian CCTV sources, but they are *still images* (no video release), daytime only, and come from Bengaluru police Safe City cameras. IISc released both publicly under CC BY 4.0 [S6].
   - **The owner must decide whether a public CC BY release of police-camera images counts as "police data"** (decision D1).
2. **The demo footage has to be assembled from four kinds of source:**
   - (a) Wikimedia Commons CC0 / public-domain clips. You may commit these to the repo.
   - (b) The HELMET dataset (CC BY 4.0, verified through the OSF API). It may be shown in the video with credit.
   - (c) Pixabay and Pexels Indian junction clips. They may be used and shown, but **not redistributed**. Their terms also restrict scraping, bulk copying and ML use, so treat them as demo-inference only, fetched by the user and not committed (decision D3).
   - (d) "PD-automated" Chinese CCTV crash clips on Commons. Their public-domain status depends on jurisdiction (decision D4).
3. **Three datasets in PRD §5 cannot be used.**
   - **AI City Track 5:** its licence limits use to the challenge, is "not generally distributable", and the term ends with the challenge [S18].
   - **LoLTV:** no public link, and it contains confidential Mumbai Police CCTV [S26].
   - **Indian_LPR:** not public [S30].
   - Do not use the Roboflow re-uploads of the AI City data either.
4. **Night is the biggest gap.**
   - UVH-26, BMD-45 and HELMET are all daytime only.
   - I found no landscape, elevated, real-time Indian night clip under a clean licence.
   - Night is therefore handled with synthetic augmentation plus a *small* real-night test set, and reported honestly as a limitation.
5. **Detector licence.** Ultralytics YOLO11/YOLO12 and the models trained with it are AGPL-3.0 by default [S74].
   - Recommended: an **all-Apache-2.0 stack**.
   - Use the **UVH-26 RT-DETRv2-S weights** (already fine-tuned on Indian CCTV [S5]) for vehicles with no training.
   - Use a COCO-pretrained **D-FINE-S or RT-DETRv2-S** for persons.
   - Train small **D-FINE-N / RF-DETR-N** heads for helmet, plate and phone.
   - Track with **`trackers` ByteTrack** (Apache-2.0) and read plates with **PaddleOCR PP-OCRv6** (Apache-2.0).
6. **Rules versus learning.** Triple riding, wrong-side, speed, near-miss (PET/TTC), failure-to-yield and the first crash stage are **rules on tracks**, so they need no training data, only test data. The learned parts are the detectors (vehicle, person, head/helmet, plate, phone), OCR, and an optional crash video classifier.
7. **Download size.**
   - The must-have set is **≈29 GB** of published sizes (mostly HELMET), plus a few small items with no published size.
   - Everything listed comes to **≈492 GB**, which fits in the 750 GB free, but the big optional sets (BMD-45, BrnoCompSpeed, full UVH-26) are **not needed before 20 Dec**.
8. **BrnoCompSpeed is unlikely to arrive before the deadline.** It is available on request only and the host did not resolve. Use PRD's fallback: VS13 [S47] and/or lane-marking calibration, labelled as such.

### Five-day critical path (proposed)

| Day | Work |
|---|---|
| D1 (15–16 Dec) | Owner decisions D1–D5. Download the P0 items (§6). Run the UVH-26 RT-DETRv2-S and COCO person models on the demo clips. Bring up tracking and calibration. |
| D2 | Train the helmet head detector and the plate detector on Kaggle. Hand-label the Indian test set (§5.3, minimum version). |
| D3 | Rules for triple riding, speed, wrong-side, PET/TTC, yield and crash. Evaluate on HELMET test, CATTAC, VS13 and the Commons crash clips. |
| D4 | Accuracy page numbers. Failure gallery (night, rain). Record the demo video. |
| D5 | Buffer, README credits, deck, submit. F5 (phone) is cut to "experimental / roadmap" if it is not ready. |

### Decisions needed before any download

The decisions are D1–D8 in §7. In short:
- D1: is UVH-26 acceptable?
- D2: Apache-2.0 or AGPL stack?
- D3: Pexels and Pixabay?
- D4: PD-automated crash clips?
- D5: which licence-unclear training sets (CADP, TAD, FPI-Det, IURS) are allowed?

---

## 2. Demo footage: shortlist and shot script

### 2.1 What each footage licence allows

| Source type | Show in demo video | Commit to repo | Use for ML training / evaluation | How the repo gets it |
|---|---|---|---|---|
| Commons CC0 (Kochi clip) [S54] | Yes | Yes | Yes | Commit it (12.4 MB) |
| Commons "PD-automated" CCTV crash clips [S61][S62][S63] | Yes, with caveat: the public-domain theory depends on jurisdiction, so blur people and plates | Yes, with the same caveat | Yes, with the same caveat | Commit, or fetch from Commons |
| HELMET (CC BY 4.0) [S14] | Yes, with attribution and a note of changes | Yes, a few 10 s sample clips with attribution | Yes | Commit 3–5 sample clips and a script for the full set |
| Pixabay / Pexels [S70]–[S73] | Yes. No identifiable person may be shown "in a bad light", so blur faces and plates and frame violations as aggregate events | **No** (no standalone redistribution) | **Avoid training.** The terms prohibit scraping, bulk or systematic copying and ML use without permission. A small hand-labelled *evaluation* set from 2–3 clips is decision D3 | `samples/README` lists the page URLs. The user downloads manually, and a script checks SHA-256 and the expected path. A script that fetches the CDN URLs directly would work technically, but it is automated copying, so manual download is the conservative choice |
| AI City T5, TAD, CADP, UCF-Crime | **No** | **No** | AI City: no. The others: see §3 | — |

### 2.2 Candidate clips, viewed through poster frames or metadata

The score (1–5) reflects fit to the brief: a fixed elevated view, Indian mixed traffic, the module content, at least 720p, at least 20 s, and the licence.

| # | Clip | Visible content | Specs | Angle | Licence | Score |
|---|---|---|---|---|---|---|
| 1 | Pixabay 8698, surendrabhati [S53] | Busy Indian junction at dusk: zebra crossing with pedestrians, two-wheelers including pillions (helmet status hard to see), autos, a signal. Location given as Jodhpur in an earlier read (unverified) | 1920×1080, 0:39, fps n/p | Fixed, about first-floor height | Pixabay Content Licence | **5** (pedestrian, junction) |
| 2 | Commons "Kochi traffic 20260903 182015.webm", L. Shyamal [S54] | Divided bridge road at dusk, many two-wheelers, a straight segment with lane markings | 1080p, 23.4 s, 12.36 MB | High, fixed | **CC0** | **5** (speed, wrong-side, counting; repo-safe) |
| 3 | Pixabay 120678, sharmavinnu0 [S55] | Mumbai, seen from a skywalk: divided road plus service road, many near-field two-wheelers, bus, autos, pedestrians | 1920×1080, 0:34 | Elevated, fixed | Pixabay | **5** (live, helmet, counting) |
| 4 | Pixabay 154195, sharmavinnu0 [S56] | Mumbai, straight multi-lane road seen from above | 3840×2160, 28.9 s | Overhead or elevated | Pixabay | **4–5** (speed) |
| 5 | Pexels 30169851, aksinfo7 [S57] | Mumbai intersection from a foot over-bridge: zebra crossing, waiting two-wheelers, pedestrians crossing | 4K, 30 fps, 0:20 | Elevated | Pexels | **4** (pedestrian backup) |
| 6 | Pexels 30230719, aksinfo7 [S58] | Elevated view of a divided road, many taxis, few two-wheelers | 4K, 30 fps, 1:01 | Elevated | Pexels | 3 |
| 7 | Pexels 3696015 [S59] | Drone top-down view of an Indian divided road | 1080p, 24 fps, 0:22 | Top-down (not CCTV-like) | Pexels | 3 |
| 8 | Pixabay 44624, amolsonar [S60] | Dhule, heavy rain on a street | HD, 0:20 | Fixed, slightly elevated | Pixabay | **3–4** (rain) |
| 9 | Commons "Truck overturned in Yinchuan, 2025-03-02.webm" [S62] | Street CCTV on a wet or snowy road. A red truck hits a white car in its blind spot and overturns | 1280×720, 89.3 s, 27.95 MB | Elevated CCTV | Public domain ("PD-automated"; source Douyin) | **4** (crash plus adverse weather) |
| 10 | Commons "Jilin Tonghua car rear-end collision accident, 2025-03-11.webm" [S61] | Shop CCTV over a road. A van causes a chain rear-end collision | 1280×720, 42.6 s, 16.16 MB | Elevated CCTV | Public domain ("PD-automated") | **4** (crash) |
| 11 | Commons "White van crashes into police station gate while parking.webm" [S63] | CCTV ("Camera 01") of a forecourt. Low-speed crash into a gate; a two-wheeler in the background | 960×720, 68 s, 12.67 MB | Elevated CCTV | Public domain ("PD-automated") | 3 |
| 12 | HELMET clips [S14][S15] | Myanmar roads; motorcycles with up to several riders; labels per seat for helmet use | 1920×1080, 10 fps, 10 s each, 910 clips | About 2.5 m high, not overhead | **CC BY 4.0** | **4** (helmet, triple; labelled; not Indian) |
| 13 | Pexels 30213783, aksinfo7 [S64] | Indian city junction **at night**: two-wheelers, autos, bus, pedestrians | 4K, 30 fps, 0:09 | Eye level | Pexels | 2–3 (night, short) |
| 14 | Pixabay 24544 [S66] | Mumbai seafront road **at night**, mostly cars | 1080p, 12.8 s | Low, from the median | Pixabay | 2 |
| 15 | Pexels 32606496, Nitai Mondal [S65] | Kolkata street **at night**, high view. Motion blur suggests time-lapse (unverified) | 1080p, 30 fps, 0:07 | High | Pexels | 2 (too short) |
| 16 | Pexels 34430107 [S67] | Monsoon rain, water tanker, parked two-wheelers | 4K, 60 fps, 0:13 | Street level, under a shelter | Pexels | 2 |
| 17 | Pexels 27077352, Raipur [S68] | High-angle Indian traffic (poster not viewed) | 1080p, 50 fps, 0:53 | High (from page text) | Pexels | ? (view it before deciding) |
| 18 | CATTAC wrong-way-cycling validation videos [S49] | CCTV wrong-way cycling, 4 validation videos (location n/p) | n/p | CCTV per the paper title [S48] | **Apache-2.0** | 3 (wrong-side backup; not viewed) |

**Rejected** (viewed or checked):
- *Not CCTV-like or wrong format:* Commons "Traffic in Hyderabad.webm" (handheld at rider level), the Gangtok clip (vertical), the Kolkata .ogv (176×144), and Pexels 34430025, 34759745, 34574490, 35262193 and 34700730 (street level or vertical).
- *Not usable as fixed real-time footage:* Pixabay 280390 (vertical drone), 50667 (handheld), 88922 and 99704 (Taipei night, time-lapse).
- *Dashcam, not CCTV:* Commons "e-scooter rider hit the car…", "Speeding electric motorcycle…", "Shanghai elevated exit" (a wrong-way car), "van suddenly changed lanes", "Multiple cars rear-end…". Commons lists them under *Dashcam videos*.
- *Indoor:* Commons "The van crashed into the building".
- *Graphic:* LAPD "West Traffic Division Felony Hit & Run" (a pedestrian is struck), so do not show it.

**Not yet viewed** (worth 10 minutes before recording):
- Night: Pexels 17812439, 38751905, 34779296.
- Rain: Pexels 12731802 ("high angle … rainy day"), 40294367, 29773426, 9481662; Pixabay 212726 (Kolkata monsoon).
- Other: Pixabay 237564 (Surat roundabout) and 277671 (NH44 Hosur); Pexels 15328413, 19353599, 35112221, 35758005, 27876781.

### 2.3 Shortlist per module

| Module | Primary | Backup | Gap / note |
|---|---|---|---|
| F0 live view, counting | Pixabay 120678 | Kochi (CC0) | — |
| F1 helmet (rider and pillion) | HELMET test clips (licence-clean, labelled) **and** near-field riders in Pixabay 120678 | Pixabay 8698 | Indian clips show few clear helmet violations at this distance; caption the HELMET clips "Myanmar public dataset" |
| F2 triple riding | A HELMET test clip with 3 or more riders (find one after download) | harshas Roboflow stills (CC BY 4.0, 50 images) [S22] | **No verified Indian elevated triple-riding clip.** Say so on screen |
| F3 speed | Kochi (CC0, lane markings) | Pixabay 154195 | Show km/h as "calibrated estimate". The accuracy claim comes from VS13 or BrnoCompSpeed, not this clip |
| F4 wrong-side | Kochi or Pixabay 120678 (service road), **only if** a real wrong-side track appears | CATTAC validation video [S49] | Never stage or fake an event |
| F5 phone use | None found | FPI-Det still image (MIT) [S38], labelled EXPERIMENTAL | Probably leave it out of the video |
| F6 pedestrians (PET/TTC, yield) | Pixabay 8698 | Pexels 30169851 | If D3 is "no", there is no licence-clean Indian zebra clip, so show the module on a HELMET clip only if pedestrians appear (unverified) |
| F7 crash | Commons Yinchuan (CCTV, wet road) | Commons Jilin, then White van | Review the full clip first. Cut before any injured person is visible, and blur faces and plates |
| Night | Pexels 30213783 | Pixabay 24544; Kochi (dusk, CC0) as "low light" | Show it in the **failure gallery**, not as a success |
| Rain | Pixabay 44624 | Yinchuan (wet or snow) | Failure gallery |

### 2.4 Shot-by-shot script for the 2-minute video

Every shot is a screen recording of the TRAZEAI dashboard running from the repo, except shots 1–2, which show raw footage.

| Time | Shot | Footage | On screen | Voice-over (draft) |
|---|---|---|---|---|
| 0:00–0:07 | 1. Problem | Kochi CC0, raw | Title: "Two-wheeler riders and pedestrians: [insert MoRTH 2023 share of deaths, with table ref]" | "In India, most road deaths are riders and pedestrians." (Insert the exact MoRTH figure. Do not round from memory.) |
| 0:07–0:20 | 2. The gap | Pixabay 8698, raw; brief cut to Pixabay 120678 | Text: "The cameras already exist. No one can watch them all." | "Cities already have CCTV. What's missing is something that watches it, counts the risk and responds to crashes." |
| 0:20–0:28 | 3. One command | Terminal `docker compose up`, then the dashboard loads | The Cameras page: a 4-point calibration click on Kochi | "One command starts it on a laptop. Four clicks calibrate a camera." |
| 0:28–0:43 | 4. Live view: F0 + F1 | Pixabay 120678, then a HELMET clip | Boxes, track IDs, rider counter, per-seat badges "Rider ✓ / Pillion ✗", compliance % | "Every two-wheeler is tracked. Each rider's helmet is checked seat by seat, and decided across many frames, not one." |
| 0:43–0:50 | 5. F2 triple riding | HELMET clip with 3 or more riders | Event card "Triple riding: 3 riders, 2 without helmet", with a blurred plate | "Three on one bike is flagged with the evidence clip." |
| 0:50–1:00 | 6. F3 speed + F9 LED | Kochi | Speeds over tracks; the LED board copy "YOUR SPEED 52 — SLOW DOWN" (number from the run) | "Speed comes from the calibrated road plane. The board gives feedback, not fines." |
| 1:00–1:12 | 7. F6 pedestrians | Pixabay 8698 | Zebra and kerb zones, PET/TTC lines, a "Failure to yield" event, heatmap | "At crossings, it measures near-misses and whether vehicles yield, so engineers know which crossing to fix." |
| 1:12–1:25 | 8. F7 crash | Commons Yinchuan | Alert card, then the map with the nearest trauma centre and route (OSM/OSRM), then the report PDF with the **SIMULATED** insurance status | "A crash raises an alert in seconds, with the clip, location, nearest trauma centre and a pre-filled report." |
| 1:25–1:30 | 9. Review and privacy | Violations page | Faces and plates blurred; "Reveal" is logged | "A human reviews every violation. Faces and plates stay blurred by default." |
| 1:30–1:42 | 10. Proof | Accuracy page | Per-module P/R with *n*; day / night / rain split; failure gallery (night clip, rain clip) | "Here is how well it works, and where it fails: at night and in heavy rain." |
| 1:42–1:55 | 11. Impact | Analytics page plus a slide | Compliance %, yield rate, crash-to-alert time; lives-saved figure labelled **ESTIMATE**; cost per junction vs ANPR | "Using existing cameras, a district can raise helmet use and shorten crash response." |
| 1:55–2:00 | 12. Next and credits | Slide | Pilot ask; real Vahan / e-challan integration; night data; "Data: UVH-26 (IISc, CC BY 4.0), HELMET (CC BY 4.0), Wikimedia Commons, Pixabay, Pexels…" | "Next: a district pilot. All data public and credited." |

### 2.5 Live jury demo: how it should run

**Primary: live inference on the Mac from the repo**
- Run the video engine *natively* (Python 3.12, MPS or ONNX Runtime CPU).
- Run the server and dashboard natively or in Docker. Docker on macOS gives containers no Metal/MPS access (unverified in this session), so the `docker compose up` path is CPU-only on a Mac.
- Process at a reduced size (for example 960×540, every 2nd frame) and show a **real FPS counter**.
- Measure latency on the M5 and report it as measured. No speed figure is claimed in this plan.

**Secondary: replay mode**
- `make precompute` runs the *same repo code* offline on each sample clip and stores the events. The dashboard replays them in sync.
- Label it on screen as "REPLAY of recorded run". Use it for heavy modules (crash, pedestrian) or if the live FPS is too low.

**Offline safety**
- Pre-cache the OSM tiles and the OSRM route for the demo locations.
- Point the 108/112/Telegram webhook at a local mock, so the demo needs no internet.

**Fallbacks, in order**
1. Live.
2. Replay.
3. The pre-recorded 2-minute video, kept on the laptop and on a USB stick.
4. Screenshots in the deck.

**Checklist on the day:** clips present (checksums OK), model files present, power, airplane-mode rehearsal, a 3-minute timed run.

---

## 3. Per-module dataset tables

Licence key:
- **C** = commercial use allowed.
- **NC** = non-commercial or research only.
- **?** = unclear or unverified.

The Use column says what each dataset is for: train, val, test, demo, or X (do not use).

### 3.1 Vehicles on Indian CCTV (F0)

| Dataset | Size | Format / classes | Count | View | Country | Licence | Access | Notes | Use |
|---|---|---|---|---|---|---|---|---|---|
| **UVH-26** [S3][S4] | 90 GB | COCO JSON. 14 classes: Hatchback, Sedan, SUV, MUV, Bus, Truck, Three-wheeler, Two-wheeler, LCV, Mini-bus, Tempo-traveller, Bicycle, Van, Other | 26,646 images, 1920×1080, split about 80/20. Annotation files: MV train 63.6 MB, ST train 56.2 MB | Fixed CCTV, about 2,800 Safe City cameras | India (Bengaluru), Feb 2025, daytime | CC BY 4.0 (C) | HF; gating not shown [S3] | Police Safe City source [S6] (D1). Faces and plates blurred, so no OCR use. **No video.** Image shards `000–004` allow a partial download (shard sizes n/p) | val/test (in-domain); train only if fine-tuning |
| **UVH-26 models** [S5] | n/p | YOLO11-S/X (AGPL), **RT-DETRv2-S/X**, DAMO-YOLO-T/L (Apache). Majority-vote (MV) variants | — | — | — | Apache-2.0 for RT-DETRv2 and DAMO-YOLO | HF | The paper reports large gains over COCO-trained baselines on the classes they share (re-check the exact table before quoting) [S4] | **F0 vehicle detector, as is** |
| **BMD-45** [S7][S8] | 153 GB | 14 classes, 481,947 boxes | 45,986 images, 1080p. Split 35,792 / 10,194 / 5,110 (test labels withheld) | CCTV, 3,679 cameras | India (Bengaluru), Jan–Feb 2025, daylight | CC BY 4.0 (C) | HF | Same camera network as UVH-26, so it is not an independent test. Models: YOLOv12 (AGPL), RT-DETRv2-X, RF-DETR-X (check the RF-DETR XL-family licence), D-FINE-X [S9] | Optional, after the deadline |
| IITM-HeTra [S10] | 139 MB | Classes merged to person, car, bus | 1,418 images, about 640×482 | Fixed | India (Chennai) | GPL-2.0 per DatasetNinja (?, unverified) | Kaggle mirror | Low resolution; coarse classes | X |
| Chennai trajectory data [S11] | — | xlsx trajectories, no video | — | — | India | None stated | Web | No imagery | X |
| TrafficMOT [S12] | — | 2,102 CCTV clips, 8 Indian cities, 123 at night | — | CCTV | India | No release found | — | Would be ideal, but it is not available | X |
| Bengaluru Mobility Challenge [S13] | — | Videos | — | CCTV | India | Competition only; police source | DataPort | — | X |

### 3.2 Helmet: rider and pillion, improper or half helmet (F1)

| Dataset | Size | Format / classes | Count | View | Country | Licence | Access | Notes | Use |
|---|---|---|---|---|---|---|---|---|---|
| **HELMET** [S14][S15] | ≈26.93 GB (HyperAI [S16], unverified) | Box per motorcycle. 36 classes encode helmet use for each seat (driver plus passenger positions) | 910 clips × 10 s at 10 fps, 1920×1080; 10,006 motorcycles. Split 636 / 92 / 182 clips **by site** | Roadside, about 2.5 m high | Myanmar, 2016, daytime | **CC BY 4.0 (C)**, checked via the OSF API | OSF, public | Seat-wise labels also give the **rider count**, so they double as triple-riding labels. No head boxes. File listing unverified | **test** (cross-country), demo; train optional |
| **Mapua** motorcycle helmet [S20] | n/p | `rider_full_face`, `rider_half_face`, `rider_helmet_invalid`, `rider_no_helmet` | 1,649 images | Mixed | Philippines (inferred from the university; unverified) | CC BY 4.0 (C) | Roboflow (account to export) | Only source found with **half-face and invalid** helmet classes. Image provenance unverified | **train** |
| **EdgeVision** [S19] | n/p | BikeWithRider, Helmet, NoHelmet; 8,275 boxes | 2,392 images | Smartphone | n/p | CC BY 4.0 (C) | Mendeley | Published June 2026 | **train** |
| HelmetViolations [S21] | ≈202 MB | plate, with helmet, without helmet | 1,004 images | Top-down | ? | ? (unverified) | Kaggle | — | Only if the licence is confirmed |
| AI City 2024 Track 5 [S17][S18] | — | Videos, 9 classes | 100 + 100 × 20 s, 10 fps, 1080p | Fixed | India | Challenge-only, not distributable, term ends with the challenge | Request | Also avoid the Roboflow re-uploads | **X** |

### 3.3 Triple riding (F2)

| Dataset | Size | Format / classes | Count | View | Country | Licence | Access | Notes | Use |
|---|---|---|---|---|---|---|---|---|---|
| HELMET rider counts [S14] | (above) | Seats per motorcycle | Number of 3+ rider motorcycles n/p | Roadside | Myanmar | CC BY 4.0 | OSF | Count the 3+ cases after download | **test** |
| harshas Triple Ride Detection [S22] | n/p | triple | **50 images** | ? | India? | CC BY 4.0 | Roboflow | Too small to train on | test (supplement) |
| HELMET&TRIPLE [S23] | n/p | helmet, triple | 3,004 images | ? | ? | CC BY 4.0 | Roboflow; **0 versions** (not exportable) | Provenance unverified | X unless exportable |
| krokky triple-riding-3-class [S24] | n/p | 3 classes | 928 images | ? | ? | ? | Roboflow | Other sets exist (for example ai-lisrp, school-opawc); licences unverified | X unless verified |
| RideSafe-400 [S25] | — | Dashcam | 400 videos | Dashcam | India | — | "Coming soon" | Not available | X |

### 3.4 Plates and OCR (F0 plate reading, F8 lookup)

| Dataset | Size | Format | Count | View | Country | Licence | Access | Notes | Use |
|---|---|---|---|---|---|---|---|---|---|
| **IURS NPDS** [S35] | n/p | COCO plate boxes, no OCR text | 19,309 images at 640² (may include augmented copies) | Mixed | India | CC BY 4.0 (C) | Mendeley | **Web-scraped** source images (provenance caution) | **train** the plate detector |
| **VisionPlate** [S32] | ≈6.57 GB | YOLO boxes **and OCR text** | n/p | Mixed | India | CC BY 4.0 (C) | IEEE DataPort **subscription** [S34] | Best OCR ground truth found | test, or OCR fine-tune (if subscribed) |
| Plate YOLO & OCR [S33] | n/p | YOLO + OCR | n/p | ? | India | CC BY 4.0 | DataPort subscription | — | Alternative to VisionPlate |
| IND-VNP [S31] | 3.05 GB | No box annotations described | 28,864 images | ? | India | **Conflicting** (CC BY vs CC BY-NC-SA) | Subscription | — | X |
| Indian_LPR [S30] | — | — | 16,192 images (PRD) | — | India | Not public ("legalities"); weights unlicensed | — | — | **X** |

### 3.5 Phone use while riding (F5, experimental)

| Dataset | Size | Format | Count | View | Country | Licence | Access | Notes | Use |
|---|---|---|---|---|---|---|---|---|---|
| **FPI-Det** [S38] | n/p | Face/head and phone boxes | 22,879 images | Mixed, including surveillance | ? (China likely; unverified) | MIT per README | GitHub | Built from DataFountain competition images (provenance caveat). Not specific to riders | train the phone detector |
| MOTOR [S39] | 9.66 GB subset | Riders, no phone labels | — | Rider-mounted cameras | — | Research only (NC) | HF | — | X |
| Rider-phone dataset | — | — | — | — | — | — | — | **None found** (PRD gap confirmed) | — |

### 3.6 Pedestrians, near-miss, yielding (F6)

| Source | Notes | Use |
|---|---|---|
| COCO-pretrained person class, through the detector weights (Apache-2.0 repos [S75][S78]) | COCO's own terms page could not be read (JS-rendered), so the image and annotation licence is **unverified** | person detection, no training |
| Pixabay 8698, Pexels 30169851 | The only good Indian zebra-crossing clips found | demo; small **evaluation** only if D3 allows |
| Public near-miss dataset | **None found** (PRD gap confirmed) | — |

### 3.7 Wrong-side riding (F4)

| Dataset | Size | Format | Count | View | Country | Licence | Use |
|---|---|---|---|---|---|---|---|
| **CATTAC wrong-way-cycling** [S49][S48] | 1.85 GB | `orientation_data`, `detection_data`, `final_validation` (4 videos) | Paper: 35 min of video with minute-level labels | CCTV (per the paper title) | n/p (HKUST-GZ authors; unverified) | **Apache-2.0** (code BSD-3-Clause) | **test** of the wrong-way rule; possibly an orientation classifier |
| Edge-AI node videos (arXiv 2601.07845) | Only 6 violation videos (search snippet; unverified) | — | — | — | — | ? | X |
| Indian wrong-side CCTV dataset | **None found** | — | — | — | — | — | — |

### 3.8 Speed ground truth (F3)

| Dataset | Size | Content | View | Licence | Access | Use |
|---|---|---|---|---|---|---|
| **BrnoCompSpeed** [S46] | ≈200 GB | 18 full-HD videos, about 1 h each, 6 sites; 20,865 vehicles with LiDAR optical-gate speeds | Overpass, CCTV-like | "Non-commercial" per HyperAI (unverified) | **Email request** (ispanhel@fit.vutbr.cz per README); host did not resolve | test (if it arrives) |
| **VS13** [S47] | ≈13.6 GB (earlier read; re-check) | 400 full-HD videos, 30 fps, 10 s each; 13 vehicles at known cruise-control speeds of 30–105 km/h | Camera about 1.2 m (not CCTV-like) | Unclear | Web | test (fallback) |
| Lane-marking calibration on Kochi | — | Self-consistency check only, not ground truth | — | CC0 | — | Report it as "calibration check" |

### 3.9 Crash on CCTV (F7)

| Dataset | Size | Content | View | Licence | Use |
|---|---|---|---|---|---|
| **CADP** [S42] | n/p | 1,416 traffic-camera accident segments (205 with full spatio-temporal labels), from YouTube | CCTV | **Non-commercial research only** | train/val for the video classifier (if D5 allows) |
| **TAD** [S41] | n/p | 333 videos, 261 positive (paper), or 344 (README); Chinese highway surveillance plus Weibo; 862×530 to 1432×990 | Surveillance | **No licence stated** | Only if the authors confirm the licence (owner email) |
| UCF-Crime [S43] | n/p | 1,900 videos, 128 h, 13 anomaly classes including Road Accident | Surveillance | **No licence stated** | X (or test only, if D5 allows) |
| Commons PD crash clips [S61][S62][S63] | ≈57 MB for the 3 clips | Real CCTV crashes | CCTV | Public domain (jurisdiction caveat) | **demo + test** |
| HELMET normal traffic [S14] | (above) | 910 × 10 s ≈ **2.5 h of crash-free traffic** | Roadside | CC BY 4.0 | **false alarms per camera-hour** |
| IITH accident dataset | — | Dead link; police CCTV | — | — | X |

### 3.10 Night and rain

| Dataset | Size | Content | Licence | Use |
|---|---|---|---|---|
| LoLTV [S26] | — | 1,032 low-light violation images | No public link; **Mumbai Police CCTV** | **X** |
| TSBOW [S27] | n/p | Korea CCTV; 198 videos (about 32 h), 1280×720; rain, snow, haze, some night; 8 classes, YOLO | **CC BY-NC-ND 4.0**, gated (signed T&C by email), research only | Optional robustness test; **never in the demo** (ND) |
| AAU RainSnow [S28] | n/p | 22 five-minute videos from 7 Danish intersections, RGB plus thermal; rain and snow | Unverified (AAU page 403; Kaggle DOI 10.34740/kaggle/dsv/105294) | Optional rain test, if the licence is OK |
| UA-DETRAC [S29] | n/p | 100 sequences, about 10 h, 24 sites in China; cloudy, night, sunny and rainy | Unverified | Optional night test, if the licence is OK |
| Real Indian night and rain clips | — | §2.2 items 8, 13–16 | Pixabay / Pexels | Small hand-labelled test set (D3) and the failure gallery |

### 3.11 Dashcam and driving sets (low priority, not CCTV)

| Dataset | Notes | Use |
|---|---|---|
| IDD [S50] | About 10,000 images, 182 drive sequences, 34 classes. The licence is shown only after login | X |
| DriveIndia / TiHAN [S51] | Licence not stated | X |
| IDS-JODHA [S52] | CC BY 4.0, vehicle-mounted, includes a rain sequence | Optional rain-augmentation reference |

---

## 4. Training plan

### 4.1 Model choice and licences

| Model | Code licence | COCO AP (official) | Notes |
|---|---|---|---|
| Ultralytics YOLO11 / YOLO12 [S74] | **AGPL-3.0**. Trained models are AGPL by default; there is an Enterprise option | — | Fine for a fully open repo, but every deployer must open-source their changes or pay. The UVH-26 YOLO11 and BMD-45 YOLOv12 weights inherit this |
| **RT-DETRv2** (lyuwenyu) [S75] | Apache-2.0 | S 48.1, M 51.9, L 53.4, X 54.3. T4 TensorRT FP16 FPS: 217, 145, 108, 74 | **UVH-26 ships fine-tuned RT-DETRv2-S/X** [S5] |
| **D-FINE** [S78] | Apache-2.0 | N 42.8, S 48.5, M 52.3, L 54.0, X 55.8 | In HF transformers (`DFineForObjectDetection`) [S79]. Weights pretrained on Objects365 are not cleared for commercial use. BMD-45 ships D-FINE-X [S9] |
| **RF-DETR** [S76] | Apache-2.0 for Nano–Large; **PML** for XL/2XL and the smallest variants | N 48.4, S 53.0, M 54.7, L 56.5. T4 latency 2.3, 3.5, 4.4, 6.8 ms | Runs on MPS, with a CPU fallback for one operation [S77] |
| DEIM [S80] | Code Apache-2.0; weights licence not stated | — | Check the weights before use |
| DEIMv2 [S81] | Custom licence, DINOv3 backbone | — | **Avoid** |
| DAMO-YOLO (UVH-26 T/L) [S5] | Apache-2.0 | — | An alternative fast vehicle model |
| YOLOX, RTMDet / MMDetection | Apache-2.0 (**unverified** in this session) | — | Not needed |

**Recommended stack (decision D2: Apache-2.0)**

| Role | Choice | Training |
|---|---|---|
| Vehicles (14 Indian classes) | **UVH-26 RT-DETRv2-S (MV)**, exported to ONNX | **None** before the deadline. After the deadline: fine-tune D-FINE-S or RF-DETR-S on UVH-26 plus a BMD-45 subset |
| Persons (riders, pedestrians) | COCO-pretrained **D-FINE-S** (or RT-DETRv2-S), person class only | None |
| Tracking | **`trackers` ByteTrack** (Apache-2.0) [S83] with **supervision** (MIT) [S82] for zones, lines and annotators | — |
| Head / helmet | **D-FINE-N or RF-DETR-N**, run on the crop of each two-wheeler track | Kaggle, about 1–2 GPU-h (estimate) |
| Plate detection | D-FINE-N or RF-DETR-N | Kaggle, about 2–4 GPU-h (estimate) |
| OCR | **PaddleOCR PP-OCRv6** small or tiny (Apache-2.0; ONNX export) [S37]. Alternative: **fast-plate-ocr** (MIT) fine-tuned on Indian plates [S36] | Optional fine-tune |
| Face blur (board photos, UI, exports) | **YuNet** from OpenCV Zoo (MIT) [S88]; finds faces of about 10–300 px. For faces it misses, blur the face area given by pose keypoints (nose, eyes, ears). Plates are masked with the plate detector | None |
| Phone (F5) | D-FINE-N on FPI-Det, plus **RTMPose via rtmlib** (Apache-2.0; some weights come from NC datasets) [S40] | Kaggle, about 3–5 GPU-h (estimate). Cut it first if time is short |
| Crash classifier (optional) | **X3D-S** from PyTorchVideo (Apache-2.0) [S44]. *Not* VideoMAE: its weights are CC BY-NC 4.0 [S45] | Kaggle, about 1–2 GPU-h on CADP (estimate) |

If the owner prefers PRD's YOLO11 (AGPL), the same plan works, but the README must state AGPL and the UVH-26 YOLO11 weights can be used directly.

### 4.2 What is learned and what is a rule

| Module | Learned | Rules on tracks |
|---|---|---|
| F0 | Vehicle and person detection; plate detection and OCR | ByteTrack; homography (4 points); voting across frames; rider counter (person–bike association) |
| F1 helmet | Head-helmet detector (helmet / no_helmet / improper) | Head → bike → **seat order** (projected along the bike's direction of travel: rider, pillion 1, pillion 2); majority vote over at least K frames |
| F2 triple | — | 3 or more persons associated with one two-wheeler (or ≥3 seats from heads) for at least N frames |
| F3 speed | — | Ground-plane displacement / Δt, median-smoothed, minimum track length, limit set per camera |
| F4 wrong-side | — | Direction vector set per lane zone. Flag when the track direction · zone direction < 0 over at least X m |
| F5 phone | Phone detector; pose keypoints | Phone near head or hand **and** wrist near ear or head tilted, for at least K frames. Always sent to human review |
| F6 pedestrian | — | PET and minimum TTC for each pedestrian–vehicle pair; zebra and kerb zones; yield = the vehicle slows or stops while a pedestrian is in or waiting at the zone |
| F7 crash | Optional X3D-S false-alarm filter | Sudden deceleration, then stillness in the carriageway; track-box overlap; two-wheeler box aspect flip (fallen); person lying (pose torso angle); crowd forming; traffic diverting around one spot → score → alert |

### 4.3 Class taxonomy and label remapping

**Detector level**
- Keep the UVH-26 14 classes as the model outputs.
- The rules use coarse groups:
  - `two_wheeler`
  - `three_wheeler`
  - `bicycle`
  - `car_like` = Hatchback, Sedan, SUV, MUV, Van, Tempo-traveller
  - `bus_like` = Bus, Mini-bus
  - `truck_like` = Truck, LCV
  - `other`
- `person` comes from COCO. Its role (rider or pedestrian) is assigned by association.

**Helmet head (3 classes) and source mapping**

| Source label | TRAZEAI label |
|---|---|
| Mapua `rider_full_face` | `helmet` |
| Mapua `rider_half_face` | `helmet_half`, kept as its own sub-class. *Policy decision:* the UI maps it to `helmet` or `improper` |
| Mapua `rider_helmet_invalid` | `improper` |
| Mapua `rider_no_helmet` | `no_helmet` |
| EdgeVision `Helmet` / `NoHelmet` | `helmet` / `no_helmet` |
| EdgeVision `BikeWithRider` | used only for association checks |
| HELMET per-motorcycle class (for example "DHelmetP1NoHelmet") | Parse into seats with a regex on `(D\|P0\|P1\|P2\|P3)(Helmet\|NoHelmet)` (exact class strings to confirm after download). This gives helmet status per seat **and** the rider count |

**Other modules**
- Plates: a single class, `plate`. The OCR string is checked against Indian formats (state code + RTO + series + 4 digits, and the BH series; regex to write and test, as the format details are unverified here).
- Phone: FPI-Det `phone` and `head`. The rule uses phone–head distance.

### 4.4 Training and test sources must differ

| Module | Train on | Test on (different source) | Note |
|---|---|---|---|
| Vehicles | UVH-26 (released weights) | Hand-labelled Indian frames (Kochi CC0, plus Pixabay/Pexels if D3 allows); BMD-45 val as a secondary test | BMD-45 shares the Bengaluru camera network, so call it "partly independent" |
| Helmet | Mapua + EdgeVision | **HELMET test split** (Myanmar, split by site) + hand-labelled Indian riders | — |
| Triple | (rules) | HELMET 3+ rider tracks + Indian hand labels + harshas (50 images) | — |
| Plates | IURS NPDS | VisionPlate (if subscribed); otherwise state "same-source held-out" honestly | — |
| Phone | FPI-Det | Small hand-labelled set; report *n* | — |
| Crash | CADP (+ TAD if cleared) | Commons PD clips (positives) + HELMET and Kochi (negatives, per hour) | — |
| Speed / wrong-side | (rules) | BrnoCompSpeed or VS13 / CATTAC + Indian hand labels | — |

### 4.5 Augmentation for night, rain and blur (training only)

- Low light: gamma 1.5–3.0, brightness down to 20–40%, Poisson/Gaussian sensor noise, headlight and streetlight glare (flare), colour shift to sodium-orange.
- Weather and quality: rain streaks and droplets, fog or haze, motion blur (kernel 5–15 px), defocus blur, JPEG quality 20–60, downscale then upscale (to mimic 720p CCTV).
- Geometry: scale jitter and mosaic, so that small heads are seen.
- Library: **Albumentations**. Its licence status changed recently (the AlbumentationsX fork); **verify before use**, or write the ~10 transforms in OpenCV directly.
- Report results on **synthetic night separately** from **real night**. Never present synthetic night as real.

### 4.6 Hardware and compute

| Option | GPU | Quota | Notes |
|---|---|---|---|
| **Mac (M5, 16 GB, MPS, Python 3.12)** | Apple GPU (MPS) | Unlimited | Use fp32. Some operations fall back to CPU (RF-DETR [S77]). Good for: inference, ONNX export, labelling, crop classifiers, rules, evaluation. Training DETR models here is possible but slow; batch about 4–8 at 640 px (estimate) |
| **Kaggle** | P100 16 GB or 2× T4 | About 30 GPU-h/week, sessions about 12 h (third-party sources [S87], **unverified**; the live quota is on your Kaggle settings page) | Main training. Upload subsets as private Kaggle datasets |
| **Colab (free)** | Usually T4, not guaranteed | Google does not publish limits; they fluctuate [S86]; sessions reported up to about 12 h | Backup |

**Budget estimate:** about 8–15 GPU-hours in total (helmet + plate + optional phone and crash), which fits one Kaggle week. These are estimates; time one epoch first.

**Disk:** the P0 + P1 downloads plus extracted frames fit comfortably in 750 GB. HELMET frame extraction would be about 91,000 frames (910 × 100), at a size not yet measured.

---

## 5. Evaluation plan

### 5.1 Metrics and targets (from PRD §7)

| Module | Metric | Target | Test set |
|---|---|---|---|
| F0 detection | mAP50 and mAP50:95 per class; recall for `two_wheeler` and `person` | Report (no PRD target) | Indian hand-labelled set; UVH-26 val (in-domain) |
| F0 tracking | HOTA / IDF1 (TrackEval; licence unverified) on labelled tracks | Report | Indian hand-labelled tracks |
| F0 rider counter | Count error % per clip | Report | Indian set, HELMET test |
| F0 plates | Plate-level exact match; character error rate (CER) | Report | VisionPlate, or held-out data |
| **F1 helmet** | Track-level, per-rider P and R; split by seat (rider, P1, P2) and by day / dusk / night / rain | **P ≥ 90%, R ≥ 85%** | HELMET test + Indian set |
| **F2 triple** | Track-level P (and R) | **P ≥ 85%** | HELMET 3+ riders + Indian set |
| **F3 speed** | MAE (km/h), share within ±5 km/h | **MAE ≤ 5 km/h** | BrnoCompSpeed subset, or VS13; Kochi as a calibration check only |
| F4 wrong-side | Track-level P and R | Report with *n* | CATTAC + Indian set |
| F5 phone | P and R, **experimental** | Report with *n* | Small hand-labelled set |
| F6 near-miss / yield | Event-level P and R for "serious" conflicts; PET error (s) against manual frame counts; agreement on yield rate | Report with *n* | Pixabay 8698 / Pexels 30169851 (D3) |
| **F7 crash** | Detection rate; **false alarms per camera-hour**; crash-to-alert time (median, p95) | **Alert ≤ 5 s** | CADP / TAD held-out, Commons PD clips; HELMET (≈2.5 h) + Kochi for false alarms |
| System | FPS and latency on the M5 (MPS and ONNX CPU) | Report measured | All demo clips |

Show the **95% Wilson confidence interval** and *n* next to every number. For example, with recall at 85%, a 95% CI is about ±4 points at n = 300 positives and about ±7 points at n = 100.

### 5.2 Day / night / weather split

- Tag every test item as day, dusk, night or rain, and real or synthetic.
- The Accuracy page (F10) shows each split separately, plus a **failure gallery**: misses and false positives with thumbnails, faces and plates blurred.

### 5.3 Hand-labelled Indian test set

| Version | What | Size | Labelling effort (estimate) |
|---|---|---|---|
| **Minimum (fits the deadline)** | Boxes for every vehicle and person; tracks with per-rider helmet status and rider count | **150 frames** (1 every 2–3 s from 5–6 clips) and **≈150–300 rider tracks** | About 1–1.5 days, using model pre-labels |
| Full (after the deadline) | The same, plus night and rain | **400–600 frames**, at least 300 riders, at least 50 night riders, all wrong-side and near-miss events in the clips | About 4–5 days |

**Tooling**
- **CVAT Community** (MIT; exports COCO, YOLO and MOT) [S84], self-hosted.
- Or **Label Studio** (Apache-2.0) [S85] if CVAT will not run on Apple Silicon. Track interpolation and support are unverified for both.
- Pre-label with the detector and correct the labels. Mark every item "unlabelled-eligible" or "uncertain" rather than guessing.

**Clip sources**
- Kochi (CC0). Pixabay/Pexels clips only if D3 allows evaluation use.
- Keep the clip list, the frame indices and the labeller in `eval/manifest.csv`.

---

## 6. Download list with approval checklist

Priority levels:
- **P0** = needed for the 20 Dec submission.
- **P1** = useful if time allows.
- **P2** = after the deadline.

Tick each box only after the owner approves it.

| ☐ | # | Item | Source | Size (published) | Licence | For | Priority |
|---|---|---|---|---|---|---|---|
| ☐ | 1 | Commons Kochi, Jilin, Yinchuan and White van clips | [S54][S61][S62][S63] | 12.36 + 16.16 + 27.95 + 12.67 MB ≈ **0.07 GB** | CC0 / PD | Demo, test | P0 |
| ☐ | 2 | Pixabay 8698, 120678, 154195, 44624; Pexels 30169851, 30213783 (manual download) | [S53]–[S57][S60][S64] | n/p | Pixabay / Pexels (D3) | Demo (+ eval if D3) | P0 |
| ☐ | 3 | UVH-26 **RT-DETRv2-S** weights | [S5] | n/p | Apache-2.0 | F0 vehicles | P0 |
| ☐ | 4 | COCO-pretrained D-FINE-S (or RT-DETRv2-S) weights | [S78][S75] | n/p | Apache-2.0 | Persons | P0 |
| ☐ | 5 | **HELMET** (or the test split plus a sample of the train split) | [S14] | **≈26.93 GB** (unverified [S16]) | CC BY 4.0 | F1/F2 test, demo, false alarms | P0 |
| ☐ | 6 | Mapua helmet set | [S20] | n/p | CC BY 4.0 | F1 train | P0 |
| ☐ | 7 | EdgeVision | [S19] | n/p | CC BY 4.0 | F1 train | P0 |
| ☐ | 8 | IURS NPDS | [S35] | n/p | CC BY 4.0 | Plate detector | P0 |
| ☐ | 9 | PaddleOCR PP-OCRv6 models | [S37] | n/p (1.5M–34.5M params) | Apache-2.0 | OCR | P0 |
| ☐ | 10 | CATTAC wrong-way-cycling | [S49] | **1.85 GB** | Apache-2.0 | F4 test | P0 |
| ☐ | 11 | VS13 | [S47] | ≈13.6 GB (re-check) | Unclear | F3 test | P1 |
| ☐ | 12 | CADP | [S42] | n/p | NC research (D5) | F7 classifier | P1 |
| ☐ | 13 | FPI-Det | [S38] | n/p | MIT (provenance caveat, D5) | F5 | P1 |
| ☐ | 14 | rtmlib RTMPose weights | [S40] | n/p | Apache-2.0 code; check the weights | F5, F7 pose | P1 |
| ☐ | 15 | X3D-S (PyTorchVideo) | [S44] | n/p | Apache-2.0 | F7 classifier | P1 |
| ☐ | 16 | UVH-26 **val** subset (in-domain test) | [S3] | Part of 90 GB (shard sizes n/p) | CC BY 4.0 | F0 test | P1 |
| ☐ | 17 | TAD | [S41] | n/p | **None stated** | F7, only if the authors confirm | P2 |
| ☐ | 18 | BrnoCompSpeed | [S46] | ≈200 GB | NC? (unverified) | F3 test | P2 (by request) |
| ☐ | 19 | VisionPlate | [S32] | ≈6.57 GB | CC BY 4.0 (subscription) | Plate OCR test | P2 |
| ☐ | 20 | UVH-26 full | [S3] | 90 GB | CC BY 4.0 | Vehicle fine-tune | P2 |
| ☐ | 21 | BMD-45 | [S7] | 153 GB | CC BY 4.0 | Vehicle fine-tune / test | P2 |
| ☐ | 22 | UCF-Crime, TSBOW, AAU RainSnow, UA-DETRAC | [S43][S27][S28][S29] | n/p | Unclear / NC-ND | Optional robustness tests | P2 |
| ☐ | 23 | YuNet face detector (OpenCV Zoo) | [S88] | n/p (one small ONNX file) | MIT | Face blur on board photos, the UI and exports (PRD F9, §9) | P0 |

**Totals of published sizes** (items with no published size come on top):
- P0 ≈ **29 GB**.
- P0 + P1 ≈ **42.5 GB**.
- Everything ≈ **492 GB**.

**Order:** 1 → 3 → 4 → 23 → 10 → 6 → 7 → 8 → 9 → 5 (start it early in the background; HELMET is the largest P0 item) → 2 → P1 → P2.

At 100 Mbit/s, HELMET takes about 36 minutes and UVH-26 about 2 hours (arithmetic only; real OSF and HF speeds will vary).

---

## 7. Owner actions

### Decisions, before any download

| # | Decision | Recommendation |
|---|---|---|
| D1 | Do the UVH-26 / BMD-45 images (Bengaluru police Safe City cameras, publicly released by IISc under CC BY 4.0) count as "police data"? | Treat them as **public CC BY data**, and disclose the camera source in the README. If the answer is *no*, F0 falls back to COCO classes only (no auto-rickshaw class) and the Indian-CCTV accuracy claim is lost |
| D2 | Apache-2.0 stack or Ultralytics AGPL? | **Apache-2.0** (RT-DETRv2 / D-FINE / RF-DETR-N), which needs a PRD F0 edit |
| D3 | Pexels / Pixabay: demo-only (not committed), plus a small manual evaluation set? | Yes for the demo, with manual download plus a checksum script. Evaluation use is your call: the terms restrict ML use |
| D4 | Use the "PD-automated" Chinese CCTV crash clips? Showing crash footage at all? | Yes, with blur, no injured people shown, and a credit line |
| D5 | Which licence-unclear training sources to allow: CADP (NC), TAD (none), FPI-Det (MIT, competition-derived), IURS (web-scraped)? | Allow CADP, FPI-Det and IURS with disclosure. Use TAD only after the authors confirm the licence |
| D6 | Drop AI City T5, LoLTV, Indian_LPR and TSBOW-in-demo from PRD §5 | **Yes** |
| D7 | Cut F5 phone to "roadmap" if it is not ready by D3 | Yes |
| D8 | Classify half-face helmets as `helmet` or `improper` | Policy call; document it in the README |

### Accounts, terms and requests (owner only; the agent must not do these)

1. **Accounts:** Kaggle (GPU), Hugging Face (check whether UVH-26 or the models need a login), Roboflow (to export Mapua).
   - Mendeley and OSF downloads: check whether a login is needed (unverified).
2. **Accept terms:** Pixabay and Pexels (read [S70]–[S73]); CADP terms; Roboflow and Kaggle terms.
3. **Emails:**
   - BrnoCompSpeed access: ispanhel@fit.vutbr.cz per [S46]. Unlikely to arrive before 20 Dec.
   - TAD authors: licence clarification.
   - VS13 authors: licence clarification.
4. **Optional:** an IEEE DataPort subscription for VisionPlate ($40 a month, or free for IEEE Society members [S34]).
5. **PRD edits** (PRD.md is read-only for this agent; suggested changes):
   - §5 table: remove AI City T5, LoLTV and Indian_LPR; set HELMET to CC BY 4.0; add CATTAC, VS13, IURS and Mapua.
   - F0: YOLO11 → the Apache-2.0 detector (if D2); "ByteTrack (trackers)".
   - F1: the night source (LoLTV → hand-labelled public night clips + synthetic, with *n*).
   - F3: add the VS13 fallback.
   - F7: TAD/CADP → CADP (+ TAD if cleared).
6. **Credits:** add the Sources list (§9) to the README and the About page. For CC BY items give the title, author, licence link and "modified: boxes and blur added".

---

## 8. Risks and fallbacks

| Risk | Likelihood | Fallback |
|---|---|---|
| 5 days is too little for every module | High | Follow the critical path in §1. Cut F5 first, then the F7 classifier (keep rules only), then BMD-45 and the vehicle fine-tune |
| D1 = "no" to UVH-26 | Medium | COCO-pretrained D-FINE-S. State the auto-rickshaw/LCV gap and the domain-gap numbers honestly |
| Stock-footage terms (D3 = no) | Medium | The demo runs on Kochi CC0 + HELMET + Commons PD + CATTAC. F6 gets no Indian zebra clip, so show it on whatever licence-clean footage has pedestrians, or as a still sequence |
| Commons PD-automated status is challenged | Low–medium | Remove the crash clip from the repo (fetch from Commons instead) and show F7 on a CADP clip only *inside the evaluation*, not in the video |
| BrnoCompSpeed does not arrive | High | VS13, plus Kochi lane-marking calibration labelled as a "calibration check" |
| HELMET download is slow or fails (OSF) | Medium | Download the test split first; use the Mapua and EdgeVision test splits as interim tests (same source, so flag it) |
| No real night data under a clean licence | High | Synthetic-night results reported separately; small real-night set (D3); clear "limitation" on the Accuracy page |
| Small heads at CCTV distance give low helmet recall | High | Run the head model on two-wheeler crops at higher resolution; vote over the track; report recall by distance band |
| MPS operation gaps or memory (16 GB) | Medium | ONNX Runtime CPU for inference; train on Kaggle or Colab |
| Kaggle quota is lower than reported | Medium | Colab; shorter schedules; smaller N-size models |
| Docker on Mac is CPU-only | High | Run the video engine natively for the live demo; keep Docker for the "one command" path |
| Crash false alarms on the jury clip | Medium | Two-signal rule + operator confirm; tune on HELMET normal hours |
| Plates unreadable at elevated distance | High | Show plate OCR on dataset close-ups (CC BY), and report read-rate by distance honestly |
| Licence mistakes in the credits | Low | Use the §9 list; one README "Data & model credits" table |

---

## 9. Sources

All accessed 14–15 Dec 2026.

**Hackathon**
- S0. CoERS Road Safety Hackathon 2027 (rules, themes, judging): https://coers.iitm.ac.in/road-safety-hackathon-2027/

**Vehicles**
- S3. UVH-26 dataset: https://huggingface.co/datasets/iisc-aim/UVH-26
- S4. UVH-26 paper: https://arxiv.org/abs/2511.02563
- S5. UVH-26 models: https://huggingface.co/iisc-aim/UVH-26
- S6. IISc release note: https://www.iisc.ac.in/events/aim-iisc-announces-public-release-of-uvh-26-dataset-and-vision-models-for-indian-urban-traffic/
- S7. BMD-45 dataset: https://huggingface.co/datasets/iisc-aim/BMD-45
- S8. BMD-45 paper: https://arxiv.org/abs/2604.24419
- S9. BMD-45 models: https://huggingface.co/iisc-aim/BMD-45
- S10. IITM-HeTra (Kaggle mirror): https://www.kaggle.com/datasets/deepak242424/iitmhetra
- S11. Chennai trajectory data: https://toledo.net.technion.ac.il/?p=387
- S12. TrafficMOT: https://arxiv.org/abs/2311.18839
- S13. Bengaluru Mobility Challenge: https://ieee-dataport.org/node/13083

**Helmet and triple riding**
- S14. HELMET (OSF): https://osf.io/4pwj8/ · licence via https://api.osf.io/v2/nodes/4pwj8/
- S15. HELMET paper: https://ar5iv.labs.arxiv.org/html/1910.13232
- S16. HELMET size (HyperAI): https://hyper.ai/en/datasets/32927
- S17. AI City 2024 data: https://www.aicitychallenge.org/2024-data-and-evaluation/
- S18. AI City Track 5 licence: http://www.aicitychallenge.org/wp-content/uploads/2024/01/DATASET_LICENSE_AGREEMENT_2024_Track5.pdf
- S19. EdgeVision: https://data.mendeley.com/datasets/j82bnw7gsr/1
- S20. Mapua: https://universe.roboflow.com/mapua-university/motorcycle-helmet-detection-dataset
- S21. HelmetViolations (HyperAI): https://hyper.ai/en/datasets/36494
- S22. harshas Triple Ride: https://universe.roboflow.com/harshas-workspace/triple-ride-detection
- S23. HELMET&TRIPLE: https://universe.roboflow.com/mayiladuthurais-workspace/helmet-triple-caukv
- S24. krokky triple riding: https://universe.roboflow.com/krokky/triple-riding-detection-3-class
- S25. DashCop / RideSafe-400: https://dash-cop.github.io · https://arxiv.org/abs/2503.00428

**Night and rain**
- S26. LoLTV: https://ieeexplore.ieee.org/document/10305149
- S27. TSBOW: https://huggingface.co/datasets/SKKUAutoLab/TSBOW
- S28. AAU RainSnow: https://vbn.aau.dk/en/datasets/aau-rainsnow-traffic-surveillance-dataset (403 when fetched) · Kaggle DOI 10.34740/kaggle/dsv/105294
- S29. UA-DETRAC: https://sites.google.com/view/daweidu/projects/ua-detrac · https://arxiv.org/abs/1511.04136

**Plates and OCR**
- S30. Indian_LPR: https://github.com/sanchit2843/Indian_LPR
- S31. IND-VNP: https://ieee-dataport.org/documents/ind-vnp-indian-vehicle-and-number-plate-image-dataset
- S32. VisionPlate: https://ieee-dataport.org/documents/visionplateanpr-indian-vehicle-classification-license-plate-detection-and-ocr-dataset
- S33. Plate YOLO & OCR: https://ieee-dataport.org/documents/indian-license-plate-recognition-dataset-yolo-ocr
- S34. IEEE DataPort subscription: https://ieee-dataport.org/subscribe
- S35. IURS NPDS: https://data.mendeley.com/datasets/sxrnr7hwtk/1
- S36. fast-plate-ocr: https://github.com/ankandrew/fast-plate-ocr
- S37. PaddleOCR: https://github.com/PaddlePaddle/PaddleOCR

**Phone and pose**
- S38. FPI-Det: https://github.com/KvCgRv/FPI-Det · https://arxiv.org/abs/2509.09111
- S39. MOTOR: https://huggingface.co/datasets/Voxel51/motor_two_wheel_rider
- S40. rtmlib: https://github.com/Tau-J/rtmlib

**Crash**
- S41. TAD: https://github.com/UnicomAI/UnicomBenchmark/tree/main/TADBench
- S42. CADP: https://ankitshah009.github.io/accident-forecasting-traffic-camera/
- S43. UCF-Crime: https://www.crcv.ucf.edu/projects/real-world/
- S44. PyTorchVideo (X3D): https://github.com/facebookresearch/pytorchvideo
- S45. VideoMAE model card (cc-by-nc-4.0): https://huggingface.co/MCG-NJU/videomae-base-finetuned-kinetics

**Speed and wrong-side**
- S46. BrnoCompSpeed: https://github.com/JakubSochor/BrnoCompSpeed · https://arxiv.org/abs/1702.06441
- S47. VS13: https://slobodan.ucg.ac.me/science/vs13 · https://arxiv.org/abs/2212.01651
- S48. Wrong-way cycling paper and code: https://arxiv.org/abs/2405.07293 · https://github.com/VICA-Lab-HKUST-GZ/WWC-Predictor
- S49. CATTAC wrong-way-cycling: https://huggingface.co/datasets/CATTAC/wrong-way-cycling

**Driving datasets**
- S50. IDD: https://idd.insaan.iiit.ac.in/
- S51. TiHAN TiAND: https://tihan.iith.ac.in/TiAND.html
- S52. IDS-JODHA: https://doi.org/10.5281/zenodo.17258045

**Demo footage**
- S53. Pixabay 8698: https://pixabay.com/videos/india-crossroads-traffic-busy-road-8698/
- S54. Commons Kochi (CC0): https://commons.wikimedia.org/wiki/File:Kochi_traffic_20260903_182015.webm
- S55. Pixabay 120678: https://pixabay.com/videos/road-traffic-mumbai-india-city-120678/
- S56. Pixabay 154195: https://pixabay.com/videos/mumbai-india-urban-road-traffic-154195/
- S57. Pexels 30169851: https://www.pexels.com/video/busy-city-intersection-traffic-in-india-30169851/
- S58. Pexels 30230719: https://www.pexels.com/video/busy-mumbai-street-with-heavy-traffic-30230719/
- S59. Pexels 3696015: https://www.pexels.com/video/top-view-footage-of-the-vehicles-crossing-the-roads-3696015/
- S60. Pixabay 44624: https://pixabay.com/videos/rain-downpour-street-road-india-44624/
- S61. Commons Jilin: https://commons.wikimedia.org/wiki/File:Jilin_Tonghua_car_rear-end_collision_accident,_2025-03-11.webm
- S62. Commons Yinchuan: https://commons.wikimedia.org/wiki/File:Truck_overturned_in_Yinchuan,_2025-03-02.webm
- S63. Commons White van: https://commons.wikimedia.org/wiki/File:White_van_crashes_into_police_station_gate_while_parking.webm
- S64. Pexels 30213783: https://www.pexels.com/video/busy-night-traffic-in-urban-city-intersection-30213783/
- S65. Pexels 32606496: https://www.pexels.com/video/bustling-kolkata-street-scene-at-night-32606496/
- S66. Pixabay 24544: https://pixabay.com/videos/mumbai-india-traffic-road-street-24544/
- S67. Pexels 34430107: https://www.pexels.com/video/monsoon-traffic-in-indian-city-street-34430107/
- S68. Pexels 27077352: https://www.pexels.com/video/indian-traffic-view-27077352/

**Footage licences**
- S70. Pexels licence: https://www.pexels.com/license/
- S71. Pexels terms: https://www.pexels.com/terms-of-service/
- S72. Pixabay licence summary: https://pixabay.com/service/license-summary/
- S73. Pixabay terms: https://pixabay.com/service/terms/

**Models and tools**
- S74. Ultralytics licensing: https://www.ultralytics.com/license
- S75. RT-DETR / RT-DETRv2: https://github.com/lyuwenyu/RT-DETR
- S76. RF-DETR: https://github.com/roboflow/rf-detr
- S77. RF-DETR on Apple Silicon: https://discuss.roboflow.com/t/can-rf-detr-run-with-mac-silicon/10580
- S78. D-FINE: https://github.com/Peterande/D-FINE
- S79. D-FINE in transformers: https://huggingface.co/docs/transformers/model_doc/d_fine
- S80. DEIM: https://github.com/ShihuaHuang95/DEIM
- S81. DEIMv2: https://github.com/Intellindust-AI-Lab/DEIMv2
- S82. supervision: https://github.com/roboflow/supervision
- S83. trackers: https://github.com/roboflow/trackers
- S84. CVAT: https://github.com/cvat-ai/cvat
- S85. Label Studio: https://github.com/HumanSignal/label-studio

**Compute**
- S86. Colab FAQ: https://research.google.com/colaboratory/faq.html
- S87. Kaggle quota (third-party, unverified): https://gpuperhour.com/blog/free-cloud-gpus-and-credits · https://aicreditmart.com/ai-credits-providers/kaggle-free-gpu-tpu-30-hours-week-access-guide-2026/

**Privacy**
- S88. YuNet face detector, OpenCV Zoo (MIT licence; faces of about 10–300 px): https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet
