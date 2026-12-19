/** The technical side of the pipeline. Every number here stands in the code: engine/see.py, engine/rules.py, engine/photo.py, training/. */
import type { LaneId } from './flow'
import test from './test-results.json'

export interface Node {
  title: string
  /** Model or method. */
  tech: string
  facts: string[]
  picture: string
}

export const TRUNK: Node[] = [
  { title: 'Camera', tech: 'CCTV video', facts: ['Any IP camera', 'Read with OpenCV'], picture: 'frame-1' },
  { title: 'Frame sampler', tech: '10 frames a second', facts: ['Video becomes images', 'Every frame has its time'], picture: 'frame-2' },
  { title: 'Vehicle detector', tech: 'YOLO11s, UVH-26', facts: ['Image size 1280', '14 Indian vehicle classes'], picture: 'found' },
  { title: 'Tracker', tech: 'Hungarian matching', facts: ['Joins by place and look', 'One ID for each vehicle'], picture: 'follow' },
  { title: 'Zoom slicer', tech: 'Crop and enlarge', facts: ['Each bike, with 10% edge', 'SAHI idea, only on bikes'], picture: 'cut' },
]

export interface Branch {
  lane: LaneId
  from: 'crop' | 'track'
  node: Node
  output: string
  rule: string
  result: string
}

export const BRANCHES: Branch[] = [
  {
    lane: 'no_helmet',
    from: 'crop',
    node: { title: 'Helmet model', tech: 'YOLO11s detector', facts: ['Input 640', 'Runs twice: colour and grey'], picture: 'heads' },
    output: 'helmet / bare head',
    rule: 'Bare head ≥ 0.60 in 8 of 10 frames',
    result: 'Precision 88%, recall 83%',
  },
  {
    lane: 'triple_riding',
    from: 'crop',
    node: { title: 'Rider model', tech: 'YOLO11s classifier', facts: ['Input 224', 'Plus YOLO11m person count'], picture: 'three' },
    output: 'one / two / three',
    rule: 'Half model, half head count, ≥ 0.35 over 15 frames',
    result: `${test.triple_riding.right[0]} of ${test.triple_riding.right[1]} alerts right`,
  },
  {
    lane: 'phone_use',
    from: 'crop',
    node: { title: 'Phone model', tech: 'YOLO11s detector', facts: ['Input 480', 'Only near a head or hand'], picture: 'phone' },
    output: 'phone / head',
    rule: 'Phone ≥ 0.30 in 5 of 10 frames',
    result: 'Precision 91%, recall 86%',
  },
  {
    lane: 'papers',
    from: 'crop',
    node: { title: 'Plate model + OCR', tech: 'YOLO11s + PaddleOCR', facts: ['Input 640, grey', 'OCR reads 1 or 2 lines'], picture: 'plate' },
    output: 'TN 74 AB 1234',
    rule: 'Must fit the Indian pattern, then ask Vahan',
    result: 'Plate found: precision 94%, recall 97%',
  },
  {
    lane: 'wrong_side',
    from: 'track',
    node: { title: 'Direction map', tech: 'Rule, no model', facts: ['Road cut into 32 × 18 cells', 'Learns from 5 or more vehicles'], picture: 'way' },
    output: 'angle to the traffic',
    rule: 'Against the flow (cos < −0.7) in 8 of 10 frames',
    result: `${test.wrong_side.caught[0]} of ${test.wrong_side.caught[1]} found, no false alarm`,
  },
  {
    lane: 'overspeed',
    from: 'track',
    node: { title: 'Speed from lane lines', tech: 'Homography', facts: ['Pixels become metres', 'Line fitted over 1.2 s'], picture: 'speed' },
    output: 'km/h',
    rule: 'More than 5 km/h over the limit, 8 of 10 frames',
    result: 'Not yet compared with a speed gun',
  },
  {
    lane: 'crash',
    from: 'track',
    node: { title: 'Crash model', tech: 'YOLO11s classifier', facts: ['Input 224, every vehicle', '5 frames a second'], picture: 'crash' },
    output: 'crash / normal',
    rule: 'Score ≥ 0.70 for 3 frames and a jump of 0.35',
    result: `${test.crash.caught[0]} of ${test.crash.caught[1]} unseen crashes found`,
  },
]

export const MODELS: { name: string; job: string; net: string; input: string; data: string; ours: boolean }[] = [
  { name: 'Helmet', job: 'Helmet or bare head', net: 'YOLO11s', input: '640', data: 'EdgeVision, 1,880 Indian road photos', ours: true },
  { name: 'Rider count', job: 'One, two or three on the bike', net: 'YOLO11s-cls', input: '224', data: 'HELMET videos from Myanmar, and road camera pictures from Tamil Nadu', ours: true },
  { name: 'Phone', job: 'Phone near the head or in the hand', net: 'YOLO11s', input: '480', data: 'FPI-Det, 18,765 photos', ours: true },
  { name: 'Number plate', job: 'Where the plate is', net: 'YOLO11s', input: '640', data: 'IURS, 7,550 Indian plate photos', ours: true },
  { name: 'Crash', job: 'Crash or normal, for each vehicle that plain YOLO11s finds', net: 'YOLO11s-cls', input: '224', data: '4,804 vehicle cut-outs from CCTV accidents and normal traffic', ours: true },
  { name: 'Vehicles', job: 'Finds every vehicle', net: 'YOLO11s', input: '1280', data: 'UVH-26, Indian traffic', ours: false },
  { name: 'People', job: 'Counts people, finds walkers', net: 'YOLO11m', input: '1280', data: 'COCO', ours: false },
  { name: 'OCR', job: 'Reads the letters on the plate', net: 'PaddleOCR', input: '48 high', data: 'Ready made', ours: false },
  { name: 'Faces', job: 'Finds faces to blur them', net: 'YuNet', input: 'Full picture', data: 'Ready made', ours: false },
]
