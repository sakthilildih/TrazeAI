# TRAZEAI — Product Requirements Document

> This is the first plan, written on 14 December 2026. Some parts changed while building. Where it differs from [README.md](README.md), the README is right.

**Version:** 1.0 · **Date:** 14 Dec 2026 · **Owner:** Sakthivel R (solo entry)
**Competition:** CoERS IIT Madras Road Safety Hackathon 2027 · **Primary theme:** 02 – Protecting Two-Wheeler Riders and Pedestrians (with a Theme 03 crash-response bridge)
**Submission deadline:** 20 Dec 2026

---

## 1. One-line summary

TRAZEAI turns any ordinary CCTV camera into a road-safety system. It catches the behaviours that kill two-wheeler riders and pedestrians, measures risk at crossings before anyone dies, and detects crashes so help is sent within seconds. It needs no ANPR camera and no special hardware.

## 2. Problem

- In 2024, two-wheeler occupants (46.2%) and pedestrians (20.6%) were more than two-thirds of India's road deaths (MoRTH, *Road Accidents in India 2024*).
- About 70% of the 77,539 two-wheeler deaths in 2023 were riders or pillions without helmets. Helmets cut the risk of death by about 42% and of head injury by about 69% (Cochrane review, Liu et al. 2008).
- Wrong-side driving caused 9,432 deaths in 2023 (5.5%). Over-speeding is linked to about 70% of crashes.
- Crashes are getting deadlier: 36.3 deaths per 100 accidents in 2024, up from 21.6 in 2005. Slow detection and slow response cost lives.
- About 54% of vehicles on Indian roads are uninsured (Parliament reply, March 2023), and most of them are two-wheelers. The toll-plaza e-Detection system never checks two-wheelers, because they pay no tolls.
- Dedicated enforcement cameras are expensive: ANPR cameras cost about ₹40,000 each (Kanniyakumari SP, Times of India, June 2026), and Kerala's 726-camera project cost about ₹232 crore.

## 3. Background and prior work (honest disclosure)

I was a member of the student team from Rajalakshmi Engineering College that built **Kaaval AI** with the Kanniyakumari District Police. It was launched in June 2026 at the Nagercoil Collectorate roundabout, covered by 13+ news outlets, and I was recognised by SP Dr R. Stalin IPS. I have since left that team.

**TRAZEAI is a new system that I designed and built on my own. It shares no code and no data with Kaaval AI.** Kaaval AI is cited only as field evidence that camera-plus-LED-board enforcement on ordinary CCTV works, and that police will adopt it. Its numbers are not presented as TRAZEAI's results.

## 4. Goals and non-goals

**Goals**
1. Detect rider-safety violations (helmet for rider and pillion, triple riding, phone use, speeding, wrong-side riding) on ordinary CCTV video.
2. Measure pedestrian risk with near-misses and failure-to-yield events at crossings.
3. Detect crashes and produce an alert, ambulance routing and a pre-filled accident report within seconds (Theme 03 bridge).
4. Check the vehicle's documents (insurance, registration/fitness, PUC) from its number plate, using a simulated Vahan service.
5. Give a police-ready dashboard with a human review step before any fine.
6. Publish honest, reproducible accuracy numbers for every module, built **only from public datasets**.

**Non-goals**
- Issuing real e-challans or connecting to the real Vahan, 108 or 112 systems. These need government access, so they are simulated and clearly labelled.
- Hospital trauma-care readiness and vehicle crashworthiness. A camera cannot measure these; they go on the roadmap.
- Facial recognition or tracking people across cameras. Never.

## 5. Data policy: public datasets only

All training and evaluation uses openly available datasets, credited with their licences. The system records no new footage and uses no police data.

| Need | Dataset | What it gives | Licence / access |
|---|---|---|---|
| Indian vehicles on CCTV | **UVH-26** (IISc AIM, Bengaluru Safe City) | 26,646 1080p CCTV frames, 14 vehicle classes, pretrained YOLO11 / RT-DETR models | CC BY 4.0, models Apache 2.0 (Hugging Face) |
| Helmet for each rider seat, rider count | **HELMET** (Myanmar) | 910 CCTV-style clips, 10,006 motorcycles, helmet use per seat | OSF (check licence) |
| Helmet violations | **AI City Challenge Track 5** | 100 training videos, labels for motorbike, rider/passenger helmet and no helmet | Request from organisers |
| Extra helmet data | EdgeVision (Mendeley), Mapua helmet set (Roboflow, CC BY 4.0), HelmetViolations (Kaggle) | 4,000+ labelled images incl. half-face and invalid helmets | Per dataset |
| Triple riding | Triple Ride Detection (Roboflow) + HELMET rider counts | Triple-riding labels | Per dataset |
| Night conditions | **LoLTV** (IEEE Access 2023) | 1,032 low-light two-wheeler violation images | Linked from paper |
| Plates | **Indian Licence Plate Dataset in the wild** | 16,192 images, plate and character annotations | GitHub (sanchit2843/Indian_LPR) |
| Phone use | **FPI-Det** | 22,879 face–phone interaction images, incl. surveillance footage | Per paper |
| Crashes | **TAD** (surveillance), **CADP** (CCTV) | Crash vs normal traffic video | GitHub / paper |
| Speed ground truth | **BrnoCompSpeed** | 20,865 vehicles with LIDAR-measured speeds | Request from authors |
| Pedestrians and near-misses | COCO person (pretrained) + public CCTV clips from the datasets above | Pedestrian detection; near-misses labelled by hand for the test set | — |

**Known gaps, stated honestly:** there is no public Indian CCTV dataset for wrong-side riding, for phones on two-wheelers, or for pedestrian near-misses. These modules are rule-based on top of detection and tracking, and are tested on small sets I label by hand from public footage. Their scores are reported with the test-set size.

## 6. Users

| User | Needs |
|---|---|
| Traffic police control room | A live view, a violation review queue, crash alerts |
| District SP / traffic planners | Compliance trends, hotspots, before/after impact |
| Road engineers | Pedestrian conflict heatmaps, so they know where to fix crossings |
| Emergency responders (108/112) | Crash location, clip, nearest trauma centre, route |
| Public (via the LED board) | Immediate feedback that changes behaviour |

## 7. Features and requirements

### F0. Foundation (required)
- Video input from an RTSP stream or a video file (MP4).
- Vehicle and person detection with YOLO11 (UVH-26 weights for vehicles, COCO for people).
- Multi-object tracking with ByteTrack.
- Calibration for each camera: the user clicks 4 road points and enters the distances between them. This gives a homography that converts pixels to metres.
- Every violation is decided per track by voting across frames, never from a single frame.
- A rider counter counts every two-wheeler, so helmet compliance % = helmeted riders ÷ all riders.
- **Plate reading:** a plate detector plus OCR, read across the whole track using the clearest frame and voting.

### F1. Helmet: rider and pillion
- Head detection with helmet / no-helmet / improper-helmet classes. Each head is linked to its bike.
- Each violation records which seat it is: rider, pillion 1 or pillion 2.
- **Acceptance:** precision ≥ 90% and recall ≥ 85% on the held-out public test set; night results reported separately (LoLTV).

### F2. Triple riding
- Three or more riders linked to one bike for at least N frames.
- **Acceptance:** precision ≥ 85% on the test set.

### F3. Speed
- Ground-plane displacement over time, median-smoothed. The speed limit is set per camera.
- Output: a "YOUR SPEED XX — SLOW DOWN" message on the LED board, plus analytics. It is **feedback, not a fine**.
- **Acceptance:** mean absolute error ≤ 5 km/h on the BrnoCompSpeed subset; if that dataset is unavailable, error is reported against a lane-marking calibration.

### F4. Wrong-side riding
- A direction-of-travel zone is set per lane. A track moving against it for at least X metres is flagged.
- **Acceptance:** tested on hand-labelled public clips; precision and recall reported.

### F5. Phone use while riding
- Two cues must both hold over several frames: a phone detected near the head or hand (fine-tuned on FPI-Det), and a pose cue (hand at the ear, or head tilted).
- It is always sent to human review. **Labelled experimental**, and the accuracy is reported honestly.

### F6. Pedestrian safety
- **Near-miss:** PET (post-encroachment time) and minimum TTC (time to collision) for every pedestrian–vehicle pair, graded serious, moderate or normal. Thresholds are configurable and stated in the README.
- **Failure to yield:** the zebra crossing and kerb waiting zones are drawn per camera. A vehicle that passes through without slowing while a pedestrian is crossing or waiting is flagged (Regulation 39(1), Motor Vehicles (Driving) Regulations, 2017). The yield rate is shown as a %.
- **Output:** a conflict heatmap, events by hour and vehicle type, and clips. **For engineers, not fines.**

### F7. Crash detection and emergency response (Theme 03 bridge)
- **Signals:** sudden stop and stillness in the carriageway, track collision, a fallen two-wheeler, a person lying down (pose), a crowd forming, traffic diverting around one spot. These are combined into a score, and a video classifier trained on TAD/CADP cuts false alarms.
- **Alert:** shown on the control-room screen within 5 s of detection, with a snapshot, a 10 s clip, the location and the time. An operator confirms with one click.
- **Response pack:**
  - the nearest trauma centres, with distance and ETA (OpenStreetMap + OSRM routing);
  - simulated dispatch to 108/112 and police (a webhook or Telegram message in the demo);
  - a **pre-filled accident report** with time, place, vehicles, plates and the insurance status of each vehicle (from F8).
- **Acceptance:** detection rate and false alarms per camera-hour on the TAD/CADP test split, plus time from crash to alert.

### F8. Vehicle documents: insurance, registration/fitness, PUC
- Plate → a `VahanAdapter` interface → validity dates. The demo uses a **simulated Vahan service with fake records, shown as SIMULATED on screen**.
- Expired documents are flagged on the violation and included in crash reports.
- Real integration path: police e-challan or the NIC e-Detection APIs. Numbers from the simulation are never presented as findings.

### F9. Public LED board at the junction: instant feedback, fines optional
- **Purpose:** an immediate, visible consequence at the moment of the unsafe act. Theme 02 explicitly covers behaviour change among the highest-risk groups. Fines are one possible response, not the only one.
- **Precedent:**
  - Bengaluru Traffic Police are piloting a public board at Trinity Circle. It reads plates, shows vehicles with pending challans or expired PUC/insurance (from Vahan), and also highlights compliant vehicles. Police describe it as a nudge, not a fine-collection tool.
  - Jaipur and Gurugram run similar screens.
  - **TRAZEAI's difference:** it shows the unsafe act itself (no helmet, triple riding, speeding) as it happens, on ordinary CCTV rather than ANPR cameras. Document status comes from F8.
- **What the board shows (a board policy set by the deploying police authority):**
  - Violation type + plate: full / partly masked / hidden.
  - Photo of the violation (needs a full-colour LED screen): off / faces blurred (**default**) / faces visible (police policy only; **off by default**).
  - Speed feedback: "YOUR SPEED 52 — SLOW DOWN".
  - Positive messages between violations: "XX% of riders here wore helmets today", "Thank you for wearing a helmet".
- **Graduated response (also a policy setting):** a board warning only → the board plus an SMS warning to the registered owner → an e-challan. Repeat offenders escalate. All of this is simulated in the demo.
- **Safeguards:**
  - The board shows a violation only after track-level confirmation: a vote over N frames plus a confidence threshold.
  - Each display lasts about 8 s, and the board stores nothing.
  - Every display is logged (time, camera, event, exactly what was shown). An officer can retract a display and mark it a false alarm. The false-display rate is a tracked metric.
  - Place the board where traffic is slow or stopped (a signal stop line or a roundabout exit), with short static messages. Driver distraction was a concern raised about the Bengaluru board.
  - **In the hackathon demo,** all footage shows real people from public datasets and stock clips, so faces are always blurred and plates always masked, whatever the settings.
- **Hardware:** the board is driven over HTTP or serial, and an on-screen copy of it appears in the dashboard.
- **Acceptance:** a board message within 2 s of confirmation; zero displays before confirmation; a complete audit log.

### F10. Dashboard (React)
Pages:
1. **Live:** the video with boxes, tracks and speeds, the LED-board copy, and an event feed.
2. **Violations:** the review queue. Plates and faces are **blurred by default**; an officer must reveal them, and each reveal is logged.
3. **Crash alerts:** a map, alert cards, nearest hospitals and the route, and the report PDF.
4. **Pedestrian safety:** the heatmap, PET distribution and yield rate.
5. **Analytics:** compliance % over time, speed distribution, peak hours, hotspots.
6. **Documents:** expired-document flags (SIMULATED badge).
7. **Cameras:** setup, calibration (the 4-point click tool), and zone drawing.
8. **Accuracy:** the evaluation results for each module, split by day and night, with a failure gallery.
9. **About / cost:** cost per junction compared with ANPR, and data credits.

## 8. Architecture

```
CCTV / video file
      │
[Video engine — Python]
  detect (YOLO11) → track (ByteTrack) → calibrate (homography)
      │
  modules: helmet · triple · speed · wrong-side · phone · pedestrian · crash · plate → documents
      │ events + evidence (snapshot, clip, plate crop)
[Server — FastAPI + SQLite/Postgres + WebSocket]
  ├─ alert sender (simulated 108/112/police)
  ├─ routing (OSM/OSRM) for the nearest trauma centre
  ├─ VahanAdapter (simulated)
  └─ LED board output
      │
[Dashboard — React + Leaflet]
```

- **Runs on:** a laptop CPU (ONNX) or GPU, an Apple Silicon Mac (MPS), and an edge box (Jetson / RDK-class), optionally.
- **Packaging:** `docker compose up` runs the whole stack on sample clips from public datasets.

## 9. Privacy and safety

- Faces and plates are blurred in the UI and in every export by default (faces: the YuNet face detector, MIT licence, with pose keypoints as a backup; plates: the plate detector). Revealing them needs a role and is logged.
- The public board follows the board policy in F9. Plates are shown as the police choose. Photos have faces blurred by default; faces are shown only if the police authority switches that on. Every display is logged and can be retracted.
- No face recognition. Evidence is kept only for the configured retention period.
- The system is designed for enforcement, not surveillance, in line with MV Act Section 136A and CMVR Rule 167A. The Supreme Court has said the same in *S. Rajaseekaran v. Union of India* (2024).
- A human approves every violation before any fine or SMS. The board's instant display happens only after automatic track-level confirmation, and an officer can retract it.
- The repo and video contain only public-dataset footage, with credits and licences.

## 10. Success metrics (what judges will see)

| Criterion (marks) | Evidence TRAZEAI provides |
|---|---|
| Road safety impact (25) | Targets each major killer of riders and pedestrians, plus crash response. Lives-saved model: helmet efficacy × compliance gain × local deaths (labelled as an estimate). Pilot KPIs: compliance %, yield rate, crash-to-alert time |
| Proof of concept (20) | One-command demo; per-module precision/recall on public test splits; day/night split; failure gallery |
| Novelty (10) | Ordinary CCTV with no ANPR; instant public feedback on the unsafe act itself, with fines optional and a graduated response; near-miss analytics; crash → alert → route → report in one chain; closing the two-wheeler insurance gap that toll-plaza e-Detection leaves |
| Technical soundness (10) | Track-level voting, homography, human-in-the-loop, latency numbers |
| Problem and evidence (10) | MoRTH 2023/2024, the Cochrane review, Kaaval AI field evidence (prior work) |
| Feasibility (10) | District police deploy it; legal basis in Sec 136A / Rule 167A; Vahan/e-challan integration path; cost per junction; public violation boards are already piloted by Bengaluru Traffic Police (Trinity Circle), Jaipur and Gurugram |
| Demo video (10) | 20 s problem → 70 s live system → 30 s impact |
| Scalability and cost (5) | Reuses existing city CCTV; cost compared with ₹40k ANPR cameras |

## 11. Theme 03: what we cover and what we don't

| Theme 03 item | In TRAZEAI? |
|---|---|
| Crash detection | ✅ F7 |
| Emergency alerts | ✅ F7 (simulated dispatch) |
| Ambulance routing | ✅ F7: nearest trauma centre plus route via OpenStreetMap |
| First-responder tools | ✅ F7: clip, location and pre-filled report with insurance status |
| Trauma-care readiness | ❌ Roadmap; a camera can't measure it |
| Vehicle occupant protection | ❌ Out of scope |

The entry is submitted under **Theme 02**. F7 is presented as the post-crash part of protecting riders and pedestrians.

## 12. Build order (milestones)

1. **M1 Foundation:** repo, server, database, dashboard shell, detection + tracking + rider counter + plates, Live page working end to end.
2. **M2 Helmet + triple riding:** fine-tune and evaluate.
3. **M3 Calibration + speed + wrong-side.**
4. **M4 Pedestrian near-miss + failure to yield.**
5. **M5 Crash detection + response pack (routing, report).**
6. **M6 Phone use (experimental).**
7. **M7 Documents (simulated Vahan) + LED board nudge.**
8. **M8 Evaluation, README, deck (≤10 slides), 2-min demo video, submit.**

## 13. Risks

| Risk | Mitigation |
|---|---|
| Public datasets don't match Indian CCTV views | UVH-26 is Indian CCTV; report the domain gap honestly |
| Dataset access delays (AI City, BrnoCompSpeed) | Fall back to HELMET / open sets; document what was used |
| False alarms (crash, phone) | Track voting, two-signal rules, human confirmation |
| Simulated data mistaken for results | A SIMULATED badge everywhere, plus a statement in the README |
| Credit/originality questions | Disclosure in §3; new code only; credit every dataset |

## 14. Submission deliverables

- [ ] Idea form (theme, problem, users, solution, novelty, impact, evidence, feasibility)
- [ ] Repository with a README covering the 8 required sections
- [ ] 2-minute demo video
- [ ] Pitch deck, 10 slides or fewer
