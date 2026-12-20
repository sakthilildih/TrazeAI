<div align="center">

<img src="docs/images/logo.svg" width="96" alt="TRAZEAI logo">

# TRAZEAI

**One normal road camera. Nine safety checks. The rider is told right there, on an LED board.**

[Watch the video](submission/TRAZEAI-demo.mp4) · [Pitch deck](submission/TRAZEAI-pitch.pdf) · [Idea document](submission/TRAZEAI-idea.pdf) · [All the details](docs/DETAILS.md)

[![CI](https://github.com/sakthilildih/TrazeAI/actions/workflows/ci.yml/badge.svg)](https://github.com/sakthilildih/TrazeAI/actions/workflows/ci.yml)

<img src="docs/images/street/road.gif" width="820" alt="Me filming beside the road, then every vehicle with its speed, then one bike checked by every model">

</div>

Hi, I am Sakthivel. I built TRAZEAI alone for the CoERS IIT Madras Road Safety Hackathon 2027.
I did not want to test it only on datasets, so I stood beside real roads in Chennai, filmed the traffic with my phone, and ran everything on it.

<table>
<tr>
<td width="33%"><img src="docs/images/street/me-road.jpg" alt="Me, filming beside the road"></td>
<td width="33%"><img src="docs/images/street/me-close.jpg" alt="Filming with my phone"></td>
<td width="33%"><img src="docs/images/street/me-wide.jpg" alt="The same road from further away"></td>
</tr>
</table>

In 5 clips (160 seconds) it followed **273 vehicles**, measured **107 speeds** and raised **38 alerts**. 37 of them can be checked by eye, and **36 were right**. [See all 38](docs/images/street/alerts.jpg).

## 1. Theme and problem

**Theme 02: Protecting Two-Wheeler Riders and Pedestrians.**

In 2025, 88,070 two-wheeler users died on India's roads. 59,161 of them wore no helmet.
Number plate cameras can help, but a junction of four roads needs about twelve of them, and the fine comes days later. By then the unsafe ride is over.

## 2. Solution overview

TRAZEAI watches the video of one ordinary CCTV camera. When it sees something unsafe, the LED board on the same road tells the rider in seconds. The case then goes to a traffic officer. **Nothing becomes a fine without a person.**

It checks nine things: helmet, three on a bike, phone, wrong side, speed, number plate, crash, insurance and fitness papers, and it speaks through the LED board. [Each one explained, with pictures](docs/DETAILS.md#one-normal-camera-nine-things-it-can-do).

## 3. How it works

1. **Follow** every vehicle and measure its speed.
2. **Cut out** each bike that comes near, and make the picture clearer.
3. **Run the models** on it. I trained five of them, on 50,226 pictures.
4. **Decide** only when most pictures agree. One picture is never enough.
5. **Tell** the rider on the board, and send the case to the officer.

[The models, the rules and the wiring](docs/DETAILS.md#3-how-it-works).

## 4. Setup and run

Download this repository (green **Code** button, **Download ZIP**) and unpack it. Then:

- **Windows:** double-click `start.bat`
- **Mac or Linux:** run `bash start.sh`

It installs what it needs inside the folder and opens the website. It needs the internet and about 8 GB of space.
Start with `/app/test` (click a photo) and `/app/live` (my road clips). To run all 69 tests: `bash start.sh check` or `start.bat check`.

[Setup by hand](docs/DETAILS.md#4-setup-and-run).

## 5. Data and components

The models learned from public datasets (EdgeVision, HELMET, FPI-Det, IURS and CCTV crash pictures), plus road camera pictures from Tamil Nadu that I may use but not share. [Sources and licences](docs/DETAILS.md#data).

| Parts for one road, online prices, December 2026 | Price |
| --- | --- |
| 4K network camera (one already on the pole works too) | ₹17,249 |
| Small AI computer, RDK X3 | ₹6,216 |
| Infrared night light | ₹1,500 |
| LED board, about 4 × 2 ft | ₹18,871 |
| **Total** (pole, power, network and fitting are extra) | **₹43,836** |

## 6. Results, and where it fails

| Check | Alerts that were right | Real cases found |
| --- | --- | --- |
| **My road test in Chennai** | **36 of 37** | 36 of 43 |
| Helmet, near camera (253 photos) | 88% | 83% |
| Helmet, far camera (36 street clips) | 51 of 96 | 51 of 109 |
| Wrong side (20 minutes of video) | 18 of 18 | 18 of 26 |
| Number plate found (187 photos) | 94% | 97% |
| Phone (2,349 photos, not from road cameras) | 91% | 86% |
| Crash (8 crashes, 2.5 minutes of normal traffic) | 6 false alarms | 6 of 8 |

I want to be honest about the weak points:

- The camera must be near the road. From far away, only half of the helmet alerts are right.
- I set some limits while looking at my own clips, so that is a first road test, not an independent one.
- Crash detection is experimental, and speed is an estimate.
- I trained the models with rain, fog and night effects. With these effects on the test photos, the helmet model still finds 83% in rain and 79% at night. Real night and rain video is not tested yet.
- The government vehicle check (Vahan), the ambulance call, SMS and fines are simulated. The roadside box is designed and priced, not built.

[All tests](docs/DETAILS.md#6-results).

## 7. Demo and pitch links

- [Demo video](submission/TRAZEAI-demo.mp4), 1 minute 59 seconds
- [Pitch deck](submission/TRAZEAI-pitch.pdf)
- [Idea document](submission/TRAZEAI-idea.pdf)

## 8. Team

**Sakthivel R**, working alone: idea, data, training, engine, website, hardware design and video.

Before this I was in the student team that built Kaaval AI with the Kanniyakumari District Police. TRAZEAI is new, separate work and shares no code with it. No police force has tested or endorsed TRAZEAI.

Licence: [AGPL-3.0](LICENSE). [Sources for every number](docs/DETAILS.md#sources).
