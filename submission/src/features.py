"""The nine features, written once. Fills the deck, the idea document and the README between their marks.  python3 submission/src/features.py"""
import re
from pathlib import Path

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
# picture, name, what it does, how it works, short version for the slide, test result, short result
F = [
 ("f-heads.webp", "Helmet", "Finds a rider or a pillion with a bare head, and says which seat.",
  "Our YOLO11s detector, input 640. It looks at every head twice, in colour and in grey, because a black helmet can look like hair. A bare head must score 0.60 or more in 8 of 10 frames.",
  "YOLO11s, looks twice: colour and grey. Bare head in 8 of 10 frames.",
  "88% of alerts right, 83% found (253 photos). From a far camera: 51 of 96 right.", "88% right, 83% found. Far camera: half right"),
 ("f-three.webp", "Three on a bike", "Counts the people on one two-wheeler.",
  "Our YOLO11s classifier, input 224, looks at the whole bike. YOLO11m counts the people and the helmet model counts the heads. Half of the score comes from each side, over 15 frames.",
  "YOLO11s classifier + YOLO11m person count, joined over 15 frames.",
  "10 of 14 alerts right, 10 of 19 found (353 motorbikes).", "10 of 14 alerts right, 10 of 19 found"),
 ("f-phone.webp", "Phone", "Finds a phone in the hand or at the ear while riding.",
  "Our YOLO11s detector, input 480, trained on 18,765 photos. A phone counts only near a head or a hand, and in 5 of 10 frames.",
  "YOLO11s. Counts only near a head or hand, in 5 of 10 frames.",
  "91% right, 86% found (2,349 photos, not from road cameras). Experimental.", "91% right, 86% found. Experimental on the road"),
 ("f-way.webp", "Wrong side", "Finds who rides against the traffic. Nobody has to draw an arrow.",
  "The road is cut into 32 × 18 cells. Each cell learns its direction from 5 or more vehicles. A rider who goes against it (cos below −0.7) in 8 of 10 frames is caught.",
  "Road cut into 32 × 18 cells. Each learns its direction from the traffic.",
  "18 of 18 alerts right, 18 of 26 found (20 minutes, 448 riders).", "18 of 18 alerts right, 18 of 26 found"),
 ("f-speed.webp", "Speed", "Tells a fast rider to slow down.",
  "Lane lines are the ruler: a homography turns pixels into metres, and a line is fitted through 1.2 seconds of movement. The alert starts at 5 km/h over the limit.",
  "Homography from the lane lines: pixels become metres, then km/h.",
  "An estimate, not yet compared with a speed gun. Never a fine.", "An estimate. Never a fine"),
 ("f-plate.webp", "Number plate", "Finds the plate and reads it, with one line or two.",
  "Our YOLO11s detector finds the plate and PaddleOCR reads it. The text must fit the Indian pattern, so a 5 read as S, or a 0 read as O, is put right. On video, 3 frames must give the same number.",
  "YOLO11s + PaddleOCR + Indian plate pattern, so S and 5 are not mixed.",
  "Plate found: 94% right, 97% found (187 photos). Needs a near camera.", "94% right, 97% found. Needs a near camera"),
 ("f-crash.webp", "Crash", "Finds a crash and calls the nearest ambulance by itself.",
  "Our YOLO11s classifier scores every vehicle 5 times a second. An alarm needs 0.70 for 3 frames and a sudden jump of 0.35, so cars that only stand close together give no alarm.",
  "YOLO11s classifier. Needs a sudden jump of the score at one place.",
  "6 of 8 found, 6 false alarms in 2.5 minutes. Experimental, call simulated.", "6 of 8 found, with false alarms. Call simulated"),
 ("f-papers.jpg", "Insurance and FC", "Checks the insurance and the fitness certificate (FC) behind the plate.",
  "A plate that was read with 0.80 or more goes to the Vahan check. The answer says valid, ending soon or expired. Papers are never shown on the public board, they go to an officer.",
  "Sure plate number → Vahan → valid or expired. Never on the board.",
  "The whole path works. The Vahan answer is simulated today.", "Path works. Vahan answer is simulated"),
 ("f-board.jpg", "LED board", "Tells the rider at once what to change, and thanks those who ride safely.",
  "Only the surest alerts are shown, for 5 seconds each. The plate is partly hidden and faces are blurred with YuNet. All other alerts wait for an officer.",
  "Only the surest alerts, 5 seconds each. Faces blurred, plate part hidden.",
  "Works on screen. The real board is priced, not built.", "Works on screen. Real board not built yet"),
]


def fill(path, mark, text):
    s = path.read_text()
    new, n = re.subn(rf"(<!-- {mark} -->).*?(<!-- /{mark} -->)", lambda m: m[1] + "\n" + text + "\n" + m[2], s, flags=re.S)
    assert n == 1, (path, mark)
    path.write_text(new)


SLIDE = [("80%", "Finds a bare head"), ("75%", "Counts the people on the bike"), ("35%", "Finds a phone in use"), ("55%", "Finds who rides against traffic"),
         ("40%", "Tells a fast rider to slow down"), ("68%", "Finds it and reads it"), ("48%", "Finds it, calls the ambulance"),
         ("s-papers.jpg", "Checks the papers by the plate"), ("s-board.jpg", "Tells the rider at once")]  # place of the picture or another picture, one line


def slide_picture(p, at):
    return f'<img class="whole" src="img/{at}" alt="">' if at.endswith("jpg") else f'<img src="img/{p}" style="object-position:{at} 50%" alt="">'


fill(HERE / "deck.html", "nine", '<div class="nine">' + "\n".join(
    f'<div>{slide_picture(p, SLIDE[i - 1][0])}<div><h3><i>{i}</i>{n}</h3><p class="what">{SLIDE[i - 1][1]}</p><p>{short}</p><b>{res}</b></div></div>' for i, (p, n, _, _, short, _, res) in enumerate(F, 1)) + "</div>")
fill(HERE / "idea.html", "nine", "\n".join(
    f'<div class="feat"><img src="img/{p}" alt=""><div><h3><i>{i}</i>{n}</h3><p><b>{what}</b> {how}</p><p class="res">Test: {res}</p></div></div>' for i, (p, n, what, how, _, res, _) in enumerate(F, 1)))
cells = [f'<td width="33%" valign="top"><img src="docs/images/features/{p}" width="100%" alt="{n}"><br><b>{i}. {n}</b><br><b>{what}</b><br><br>{how}<br><br><b>Test:</b> {res}</td>'
         for i, (p, n, what, how, _, res, _) in enumerate(F, 1)]
fill(ROOT / "README.md", "nine", "<table>\n" + "\n".join("<tr>\n" + "\n".join(cells[k:k + 3]) + "\n</tr>" for k in (0, 3, 6)) + "\n</table>")
for f in F:
    (ROOT / "docs/images/features" / f[0]).write_bytes((HERE / "img" / f[0]).read_bytes())
