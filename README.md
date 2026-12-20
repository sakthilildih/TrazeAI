<div align="center">

<img src="docs/images/logo.svg" width="112" alt="TRAZEAI logo">

# TRAZEAI

**I stood on real roads in Chennai, filmed the traffic, and ran every model on it.**

**One normal road camera. Nine safety features. The rider is told right there, on an LED board.**

A rider passes without a helmet. An ordinary CCTV camera sees it, the LED board on the same road says so, and the case goes to an officer.
No special number plate camera. No fine without a person.

[![CI](https://github.com/sakthilildih/TrazeAI/actions/workflows/ci.yml/badge.svg)](https://github.com/sakthilildih/TrazeAI/actions/workflows/ci.yml)
[![Tests](https://img.shields.io/badge/tests-69%20passing-157F3D)](#tests)
![Own models](https://img.shields.io/badge/own%20AI%20models-5-FFC629)
![Trained on](https://img.shields.io/badge/trained%20on-50%2C226%20pictures-20242B)
![On-device AI](https://img.shields.io/badge/AI-on%20the%20device-22305E)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)

[Demo video](submission/TRAZEAI-demo.mp4) · [My road test](#tested-on-real-roads-by-me) · [Pitch deck](submission/TRAZEAI-pitch.pdf) · [Idea document](submission/TRAZEAI-idea.pdf) · [Run it with one file](#4-setup-and-run) · [Results](#6-results)

<img src="docs/images/street/road.gif" width="840" alt="Me filming beside the road, then every vehicle with its speed, then one bike cut out, made clearer and checked by every model">

<sub>My own clips, filmed on 20 December 2026, with the real result on them.</sub>

</div>

## Tested on real roads, by me

<table>
<tr>
<td width="33%"><img src="docs/images/street/me-road.jpg" alt="Me, filming beside the road"></td>
<td width="33%"><img src="docs/images/street/me-close.jpg" alt="The phone that filmed the clips"></td>
<td width="33%"><img src="docs/images/street/me-wide.jpg" alt="The same road, seen from further away"></td>
</tr>
</table>

Datasets are one thing, a real road is another. So I stood beside the road with my phone and filmed **5 clips, 160 seconds**, at a junction, a market road and a road with metro work. The engine checked them afterwards.

| Vehicles followed | Speeds measured | Close-ups checked by every model | Number plates read | Alerts |
| --- | --- | --- | --- | --- |
| **273** | **107** | **1,056** | **63** | **38** |

**What happens to each bike**

1. **Follow** it, and measure its speed. The known size of cars on the road is the ruler.
2. **Cut it out** of the phone camera video, up to 12 times.
3. **Make it clearer:** less noise, more light, sharper edges.
4. **Run every model:** helmet, people on the bike, phone, number plate.
5. **Decide:** at least half of the pictures must agree. Wrong side and speed come from the video.

<table>
<tr>
<td width="50%"><img src="docs/images/street/case-three.jpg" alt="Three on a bike without helmets"></td>
<td width="50%"><img src="docs/images/street/case-fast.jpg" alt="No helmet and too fast"></td>
</tr>
</table>

**How good was it?** Checked by eye, **36 of 37 alerts were right** (36 for no helmet, 1 for three on a bike). One grey helmet was taken for a bare head. The 38th alert is for speed, which nobody can judge by eye.
It missed 6 bare heads and one group of three, and 11 bikes passed too quickly to decide. It raised no alert for wrong side or phone.
Some limits were set while looking at these clips, so this is a first road test, not an independent one. [See all 38 alerts](docs/images/street/alerts.jpg), [how it works](engine/README.md#my-road-test).

| | |
| --- | --- |
| **Event** | CoERS IIT Madras Road Safety Hackathon 2027 |
| **Theme** | 02: Protecting Two-Wheeler Riders and Pedestrians |
| **Stage** | Working software. The roadside hardware is designed and priced, not yet built |

### For the judges: where to find what

| You score | Look here |
| --- | --- |
| Road safety impact | [Impact and how I measure it](#road-safety-impact) |
| Proof of concept | [My own road test](#tested-on-real-roads-by-me), [run it with one file](#4-setup-and-run), [69 tests](#tests), [results and where it fails](#6-results) |
| Novelty | [Nine things from one normal camera](#one-normal-camera-nine-things-it-can-do), told to the rider at once |
| Technical soundness | [How it works, 9 models](#3-how-it-works) |
| Problem and evidence | [The problem and the maths](#1-theme-and-problem), [sources](#sources) |
| Feasibility and cost | [Parts and wiring](#components-for-one-road-planned-online-prices-december-2026), [pitch deck](submission/TRAZEAI-pitch.pdf) |

**Contents:** [Problem](#1-theme-and-problem) · [Solution](#2-solution-overview) · [How it works](#3-how-it-works) · [Setup](#4-setup-and-run) · [Data and parts](#5-data-and-components) · [Results](#6-results) · [Links](#7-demo-and-pitch-links) · [Team](#8-team)

## 1. Theme and problem

**Theme 02: Protecting Two-Wheeler Riders and Pedestrians.**

In 2025, 88,070 two-wheeler users died on India's roads, and 59,161 of them wore no helmet. Number plate (ANPR) cameras
can help, but they cost a lot, each one covers a narrow strip of road, and the rider learns about the fine much later. The
unsafe ride goes on.

### The maths: why today's way does not scale

An ANPR camera sees about 3 metres of road. So a 9 metre road needs 3 cameras, and a junction of four roads needs 4 × 3 = 12.
Chennai's tender was ₹3.74 crore for 170 cameras: **₹2.2 lakh for each camera**.

| | Today: ANPR cameras | TRAZEAI: one normal camera and one LED board for each road |
| --- | --- | --- |
| One road, 9 m | 3 × ₹2.2 lakh = **₹6.6 lakh** | 1 set = **₹43,836** |
| One junction, 4 roads | 12 × ₹2.2 lakh = **₹26.4 lakh** | 4 sets = **₹1.75 lakh** |
| A city with 50 junctions | 600 × ₹2.2 lakh = **₹13.2 crore** | 200 sets = **₹88 lakh** |
| When the rider knows | Days later | In seconds, on the same road |

**Is this a fair comparison?** Not fully. ₹2.2 lakh is a whole project price, and ₹43,836 is parts only (pole, power, network and fitting
are extra). So I also checked with the camera price alone: at about ₹40,000 for one ANPR camera, a junction needs 12 × ₹40,000 = ₹4.8 lakh.
TRAZEAI is still less than half, because it needs one camera where ANPR needs three. The city of 50 junctions is an example.

### Road safety impact

**If 1 in 10 of the people who died without a helmet had worn one, about 2,500 would live every year** (59,161 × 10% × 42%). This is my estimate, not a promise.

| Step | What is known |
| --- | --- |
| Cameras change riders | Helmet use rose by **5.3%** after AI helmet cameras at 5 junctions in Thailand, 49,128 people counted ([study](https://tandf.figshare.com/articles/journal_contribution/Change_in_helmet_use_behavior_enforced_by_CCTV_cameras_with_automatic_helmet_use_detection_system_on_an_urban_arterial_road/12517110)) |
| Roadside boards cut crashes | **5 to 7% fewer crashes** with signs that show drivers their speed, on curves in the USA ([FHWA](https://www.fhwa.dot.gov/publications/research/safety/14020/index.cfm)) |
| Helmets save lives | **42% lower** risk of death for a rider (Cochrane review, Liu and others, 2008) |

TRAZEAI joins the camera and the board. **How I will measure it:** one junction, 8 weeks. Weeks 1 and 2 with the board off, weeks 3 to 8 with it on,
and a similar junction without a board to compare. The same camera counts helmets, three on a bike, wrong side for every 1,000 bikes, and the middle speed.
**Goal:** 5 to 10 points more helmets and wrong-side rides down by a quarter. This has not been tested yet.

## 2. Solution overview

TRAZEAI works with the video of an ordinary CCTV camera. It finds unsafe riding, shows a message on an LED board while the
rider is still on that road, and sends the case to an officer. **Nothing becomes a fine without a person.**

### One normal camera. Nine things it can do.

<!-- nine -->
<table>
<tr>
<td width="33%" valign="top"><img src="docs/images/features/f-heads.webp" width="100%" alt="Helmet"><br><b>1. Helmet</b><br><b>Finds a rider or a pillion with a bare head, and says which seat.</b><br><br>My YOLO11s detector, input 640. It looks at every head twice, in colour and in grey, because a black helmet can look like hair. A bare head must score 0.60 or more in 8 of 10 frames.<br><br><b>Test:</b> 88% of alerts right, 83% found (253 photos). From a far camera: 51 of 96 right.</td>
<td width="33%" valign="top"><img src="docs/images/features/f-three.webp" width="100%" alt="Three on a bike"><br><b>2. Three on a bike</b><br><b>Counts the people on one two-wheeler.</b><br><br>My YOLO11s classifier, input 224, looks at the whole bike. YOLO11m counts the people and the helmet model counts the heads. Half of the score comes from each side, over 15 frames.<br><br><b>Test:</b> 10 of 14 alerts right, 10 of 19 found (353 motorbikes).</td>
<td width="33%" valign="top"><img src="docs/images/features/f-phone.webp" width="100%" alt="Phone"><br><b>3. Phone</b><br><b>Finds a phone in the hand or at the ear while riding.</b><br><br>My YOLO11s detector, input 480, trained on 18,765 photos. A phone counts only near a head or a hand, and in 5 of 10 frames.<br><br><b>Test:</b> 91% right, 86% found (2,349 photos, not from road cameras). Experimental.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src="docs/images/features/f-way.webp" width="100%" alt="Wrong side"><br><b>4. Wrong side</b><br><b>Finds who rides against the traffic. Nobody has to draw an arrow.</b><br><br>The road is cut into 32 × 18 cells. Each cell learns its direction from 5 or more vehicles. A rider who goes against it (cos below −0.7) in 8 of 10 frames is caught.<br><br><b>Test:</b> 18 of 18 alerts right, 18 of 26 found (20 minutes, 448 riders).</td>
<td width="33%" valign="top"><img src="docs/images/features/f-speed.webp" width="100%" alt="Speed"><br><b>5. Speed</b><br><b>Tells a fast rider to slow down.</b><br><br>Lane lines are the ruler: a homography turns pixels into metres, and a line is fitted through 1.2 seconds of movement. The alert starts at 5 km/h over the limit.<br><br><b>Test:</b> 107 vehicles in my road test. An estimate, not yet compared with a speed gun. Never a fine.</td>
<td width="33%" valign="top"><img src="docs/images/features/f-plate.webp" width="100%" alt="Number plate"><br><b>6. Number plate</b><br><b>Finds the plate and reads it, with one line or two.</b><br><br>My YOLO11s detector finds the plate and PaddleOCR reads it. The text must fit the Indian pattern, so a 5 read as S, or a 0 read as O, is put right. On video, 3 frames must give the same number.<br><br><b>Test:</b> Plate found: 94% right, 97% found (187 photos). Needs a near camera.</td>
</tr>
<tr>
<td width="33%" valign="top"><img src="docs/images/features/f-crash.webp" width="100%" alt="Crash"><br><b>7. Crash</b><br><b>Finds a crash and calls the nearest ambulance by itself.</b><br><br>My YOLO11s classifier scores every vehicle 5 times a second. An alarm needs 0.70 for 3 frames and a sudden jump of 0.35, so cars that only stand close together give no alarm.<br><br><b>Test:</b> 6 of 8 found, 6 false alarms in 2.5 minutes. Experimental, call simulated.</td>
<td width="33%" valign="top"><img src="docs/images/features/f-papers.jpg" width="100%" alt="Insurance and FC"><br><b>8. Insurance and FC</b><br><b>Checks the insurance and the fitness certificate (FC) behind the plate.</b><br><br>A plate that was read with 0.80 or more goes to the Vahan check. The answer says valid, ending soon or expired. Papers are never shown on the public board, they go to an officer.<br><br><b>Test:</b> The whole path works. The Vahan answer is simulated today.</td>
<td width="33%" valign="top"><img src="docs/images/features/f-board.jpg" width="100%" alt="LED board"><br><b>9. LED board</b><br><b>Tells the rider at once what to change, and thanks those who ride safely.</b><br><br>Only the surest alerts are shown, for 5 seconds each. The plate is partly hidden and faces are blurred with YuNet. All other alerts wait for an officer.<br><br><b>Test:</b> Works on screen. The real board is priced, not built.</td>
</tr>
</table>
<!-- /nine -->

### The working website

<table>
<tr>
<td width="33%"><img src="docs/images/three.jpg" alt="Three on a bike"><br><b>Three on a bike</b></td>
<td width="33%"><img src="docs/images/wrong.jpg" alt="Wrong side"><br><b>Wrong side</b></td>
<td width="33%"><img src="docs/images/speed.jpg" alt="Speed"><br><b>Speed</b></td>
</tr>
<tr>
<td><img src="docs/images/plate.jpg" alt="Number plate and papers"><br><b>Number plate and papers</b></td>
<td><img src="docs/images/crash.jpg" alt="Crash and ambulance"><br><b>Crash, ambulance called (simulated)</b></td>
<td><img src="docs/images/officer.jpg" alt="The officer decides"><br><b>The officer decides</b></td>
</tr>
</table>

**Who uses it:** traffic police in the control room. **Who it protects:** riders, pillions, and the people walking on the same road.

## 3. How it works

```mermaid
flowchart LR
  A[CCTV video] --> B[10 pictures<br>a second] --> C[Find every vehicle<br>UVH-26] --> D[Follow each one]
  D --> E[Cut out and<br>enlarge each bike]
  E --> F1[Helmet model]
  E --> F2[Rider count model]
  E --> F3[Phone model]
  E --> F4[Plate model + OCR]
  D --> G1[Wrong side rule]
  D --> G2[Speed from lane lines]
  D --> G3[Crash model]
  F1 & F2 & F3 & F4 & G1 & G2 & G3 --> V{Most of the last<br>pictures agree?}
  V -->|yes| L[LED board tells the rider]
  V -->|yes| O[Officer says yes or no]
```

One picture never decides. For example, a bare head must be seen in 8 of 10 pictures.

| Model | Network | Input | Learned from | Made by |
| --- | --- | --- | --- | --- |
| Helmet | YOLO11s detector | 640 | 1,880 Indian road photos | **Me** |
| Rider count | YOLO11s classifier | 224 | 17,227 pictures, Myanmar and Tamil Nadu | **Me** |
| Phone | YOLO11s detector | 480 | 18,765 photos | **Me** |
| Number plate | YOLO11s detector | 640 | 7,550 Indian plate photos | **Me** |
| Crash | YOLO11s classifier | 224 | 4,804 vehicle pictures | **Me** |
| Vehicles | YOLO11s | 1280 | UVH-26, Indian traffic | Ready-made |
| People | YOLO11m | 1280 | COCO | Ready-made |
| Letters | PaddleOCR | 48 high | | Ready-made |
| Faces, only to blur them | YuNet | Full picture | | Ready-made |

For the browser, my models are shrunk to 8 bit: 5 to 10 MB each. They run without any cloud.

- `engine/` turns a road video into violations. `web/` is the control room; the same models also run inside the browser.
- `models/` holds [the AI models](models/README.md). `training/` trains and tests them. `rules/` follows vehicles.
- `start.bat` and `start.sh` set up and run everything.

Every model, limit and step is on the website page **Architecture**. The hardware and its wiring are on the page **Hardware**.

## 4. Setup and run

**One file does everything.** Nothing has to be installed first.

| 1. Download | 2. Start |
| --- | --- |
| **Windows:** green **Code** button, **Download ZIP**, then unpack it | Double-click **`start.bat`** |
| **Mac or Linux:** the same, or `git clone https://github.com/sakthilildih/TrazeAI.git` | `bash start.sh` in the folder |

If Windows shows a blue warning, click **More info**, then **Run anyway**.

What the file does by itself:

1. **Looks at the computer:** system, processor, and an NVIDIA card or an Apple chip.
2. **Makes its own Python 3.12 environment** (`.venv`) inside this folder, and brings its own Node.js and ffmpeg. The system stays as it was.
3. **Opens the website** in the browser. You can already test pictures: the models run in the browser and no photo leaves the computer.
4. **Gets the AI engine ready:** the right PyTorch for that computer, and the three ready-made models, checked file by file.

It needs the internet and about 8 GB of free space. The website comes first; the engine is a big download. The second start takes seconds. To stop, close the window.

| Command | What it does |
| --- | --- |
| `start.bat` or `bash start.sh` | Sets up everything and opens the website |
| `start.bat engine` or `bash start.sh engine` | Also runs the engine on the sample road video and shows the result |
| `start.bat check` or `bash start.sh check` | Sets up everything and runs all 69 tests |

**Then try these pages:**

| Page | Try this |
| --- | --- |
| `/app/test` | Click a photo: helmet, three on a bike, phone, number plate, fine, LED board |
| `/app/live` | My own road clips with what the engine found |
| `/app/violations` | Wrong side clips, and the officer's queue: approve or reject |
| `/app/crash` | Run the crash model, see the ambulance called by itself (simulated) |
| `/app/documents` | From a road picture to the insurance (simulated Vahan) |
| `/app/accuracy` | What my tests found, good and bad |

<details>
<summary><b>By hand, without the start file</b></summary>

Website: needs [Node 22 or newer](https://nodejs.org).

```bash
cd web
npm ci
npm run dev          # http://localhost:5173
```

Engine: needs Python 3.12 and [ffmpeg](https://ffmpeg.org).

```bash
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python scripts/get_models.py
.venv/bin/python engine/run.py mandalay
```

On Windows write `.venv\Scripts\python` instead of `.venv/bin/python`.
</details>

The engine takes 2 to 3 minutes for 30 seconds of video on an Apple M5, and writes to `web/public/footage/mandalay`.
More: [engine/README.md](engine/README.md), [docs/TRAINING.md](docs/TRAINING.md).

### Tests

69 unit tests check the rules, the tracking, the number plates, the fines, the LED board and the crash alarm. Some of them run
the real models on the real sample photos. GitHub runs all of them after every push.

```bash
.venv/bin/python -m unittest discover -s tests   # 45 tests: engine and real models
cd web && npm test                               # 24 tests: website
```

## 5. Data and components

### Data

| For | Dataset | Training pictures | Licence |
| --- | --- | --- | --- |
| Helmet | EdgeVision, India | 1,880 | CC BY 4.0 |
| Rider count | HELMET, Myanmar, and road camera pictures from Tamil Nadu (used with permission, not public) | 17,227 | CC BY 4.0 for HELMET |
| Phone | FPI-Det | 18,765 | MIT, as its README says |
| Number plate | IURS, India | 7,550 | CC BY 4.0 |
| Crash | Vehicles cut out of CCTV accident pictures (Kaggle) and normal traffic | 4,804 | Pictures belong to their authors, not included |
| Wrong side, test only | CATTAC | 0 | Apache 2.0 |

How the sets were split and cleaned: [docs/DATASETS.md](docs/DATASETS.md). Video credits: [engine/README.md](engine/README.md).
Ultralytics YOLO11 and models trained from it are under AGPL-3.0, so this project uses the same [licence](LICENSE).

<p align="center"><img src="docs/images/parts.jpg" width="720" alt="The four parts and their prices"></p>

### Components for one road (planned, online prices, December 2026)

| Part | Price |
| --- | --- |
| 4K network camera (one that is already on the pole works too) | ₹17,249 |
| Small AI computer, RDK X3 4 GB | ₹6,216 |
| Infrared night light | ₹1,500 |
| LED board, about 4 × 2 ft | ₹18,871 |
| **Total** | **₹43,836** |

Pole, power supplies, network switch, 4G router and fitting are extra.

### Wiring (designed, not built yet)

```mermaid
flowchart LR
  M[230 V mains] --> G[Breaker and<br>surge guard]
  G -->|230 V| P[Power supplies]
  P -->|48 V| S[PoE switch]
  P -->|12 V| N[Infrared night light]
  P -->|5 V 3 A, USB-C| R[RDK X3<br>AI computer]
  P -->|5 V| K[LED card<br>Colorlight 5A-75B]
  C[4K camera] <-->|one cable:<br>picture and power| S
  S <-->|network| R
  R -->|USB to network| K
  K -->|flat ribbons| L[LED board<br>15 P10 modules]
  P -->|5 V| L
  S <-->|network| T[4G router]
  T -.->|one small picture<br>and the facts| O[Officer in the<br>control room]
```

**Safety:** breaker and surge guard first, earth wire to the pole and the box, and only 5, 12 and 48 V to the small parts. The night light has no visible flash.
Step by step, with 3D models: website page `/app/hardware`. Facts: [web/src/content/hardware.ts](web/src/content/hardware.ts).

## 6. Results

All tests use pictures or videos that the models did not learn from.

| Check | Test | Alerts that were right | Real cases found |
| --- | --- | --- | --- |
| **My road test: no helmet, three on a bike** | 5 clips I filmed in Chennai, 273 vehicles, checked by eye | **36 of 37** | 36 of 43 |
| Helmet, near camera | 253 Indian photos | 88% | 83% |
| Helmet, near camera | 96 road camera pictures, Tamil Nadu, checked by hand | 66 of 66 | about 9 of 10 |
| Helmet, far street camera | 36 clips, 353 motorbikes | **51 of 96** | **51 of 109** |
| Three on a bike | 36 clips, 353 motorbikes | 10 of 14 | 10 of 19 |
| Wrong side | 20 minutes, 448 riders | 18 of 18 | 18 of 26 |
| Number plate (finding it) | 187 Indian photos | 94% | 97% |
| Phone | 2,349 photos, not from road cameras | 91% | 86% |
| Crash | 8 CCTV crashes, 2.5 minutes of normal traffic | 6 false alarms | 6 of 8 |

### Where it fails

- **Far cameras.** When heads are small, only half of the helmet alerts are right. The camera must be near the road. The board shows only the surest alerts.
- **Crash is experimental.** It gives false alarms, and its limits were chosen on the same 8 crashes.
- **Speed is an estimate.** It has not been compared with a speed gun, so it is only shown to the rider.
- **Wrong side:** the limits were chosen on two of the four test videos. In the other two it found 6 of 6.
- **Night and rain** are not tested on real video yet. The models are ready for it: I trained them with rain, fog and night effects added to the photos. With the same effects on the 253 Indian test photos, the helmet model still finds 83% in rain and 79% at night (83% in clear photos). The number plate model finds 94% and 93% (97% in clear photos).
- **People who sit close together** hide each other, and small children are missed.

### What is simulated

The Vahan answer, the ambulance and police call, SMS messages and fines. The website marks each one as SIMULATED.

## 7. Demo and pitch links

- Video: [submission/TRAZEAI-demo.mp4](submission/TRAZEAI-demo.mp4), 2 minutes 4 seconds
- Pitch deck: [submission/TRAZEAI-pitch.pdf](submission/TRAZEAI-pitch.pdf)
- Idea document: [submission/TRAZEAI-idea.pdf](submission/TRAZEAI-idea.pdf)

## 8. Team

**Sakthivel R**, working alone: idea, data, training, engine, website, hardware design and video.

**Earlier work.** I was a member of the student team from Rajalakshmi Engineering College that built Kaaval AI with the
Kanniyakumari District Police (June 2026). I have left that team. TRAZEAI is separate, new work and shares no code with
Kaaval AI. Kaaval AI is mentioned only as proof that a camera with an LED board is used on real roads, and its numbers are
never given as TRAZEAI's results. No police force has tested or endorsed TRAZEAI.

## Sources

- [Road Accidents in India 2025](https://morth.gov.in/backend/documents/uploaded/Road%20Accidents%20in%20India%202025.pdf), Ministry of Road Transport and Highways
- [Deaths without a helmet in 2025](https://asianews.network/one-death-every-nine-minutes-indias-road-accidents-killed-nearly-60000-people-not-wearing-helmets-in-2025/), The Statesman, 14 December 2026
- Chennai's 170 ANPR cameras for ₹3.74 crore, The News Minute, 31 August 2025. Price of one ANPR camera, about ₹40,000: The Times of India, June 2026
- [Supreme Court judgment, 4 August 2026, 2026 INSC 793](https://api.sci.gov.in/supremecourt/2025/8827/8827_2025_8_1501_72912_Judgement_04-Aug-2026.pdf): number plate cameras and insurance, direction 23.1
