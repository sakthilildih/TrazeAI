/** What the pipeline does, step by step. The same steps are drawn on the Architecture page and told for each violation. */
export interface FlowStep {
  id: string
  title: string
  text: string
  /** In public/flow. */
  picture?: string
}

const step = (id: string, title: string, text: string, picture?: string): FlowStep => ({ id, title, text, picture })

/** Every violation that needs a video starts with these. */
export const START: FlowStep[] = [
  step('video', 'Video comes in', 'From any CCTV camera beside the road.', 'frame-1'),
  step('frames', 'Split into pictures', '10 pictures from every second.', 'frame-2'),
  step('found', 'Find the vehicles', 'A YOLO11 model trained on Indian traffic marks every vehicle.', 'found'),
  step('follow', 'Follow each one', 'Every vehicle keeps its number from picture to picture.', 'follow'),
  step('cut', 'Cut out and enlarge', 'Each bike is cut out and made large, so small things are seen.', 'cut'),
]
const [VIDEO, FRAMES, FOUND, FOLLOW, CUT] = START
const VOTES = step('votes', 'Vote over a second', 'One picture can be wrong. Most of about 10 pictures must agree.')
const OFFICER = step('officer', 'The officer decides', 'It comes to the dashboard with its picture. A fine needs a yes.')

export type LaneId = 'no_helmet' | 'triple_riding' | 'phone_use' | 'papers' | 'wrong_side' | 'overspeed' | 'crash'

export interface Lane {
  id: LaneId
  name: string
  /** One line for the Architecture page. */
  short: string
  model: string
  picture: string
  steps: FlowStep[]
}

export const LANES: Lane[] = [
  {
    id: 'no_helmet',
    name: 'No helmet',
    short: 'Looks at every head: helmet or bare',
    model: 'Our helmet model, YOLO11s',
    picture: 'heads',
    steps: [FRAMES, FOUND, CUT, step('heads', 'Check every head', 'Our helmet model looks twice, in colour and in grey. The rider and the people behind both count.', 'heads'), VOTES, OFFICER],
  },
  {
    id: 'triple_riding',
    name: 'Three on a bike',
    short: 'Two models count the people',
    model: 'Our rider model and a head count',
    picture: 'three',
    steps: [FRAMES, FOUND, CUT, step('three', 'Count the people', 'One model looks at the whole bike. Another one counts the heads. Both together give the answer.', 'three'), VOTES, OFFICER],
  },
  {
    id: 'phone_use',
    name: 'Phone',
    short: 'Looks for a phone at the ear or in the hand',
    model: 'Our phone model, YOLO11s',
    picture: 'phone',
    steps: [FRAMES, FOUND, CUT, step('phone', 'Look for a phone', 'Only a phone near a head or a hand of this bike counts.', 'phone'), VOTES, OFFICER],
  },
  {
    id: 'papers',
    name: 'Insurance and FC',
    short: 'Finds the plate, reads the number',
    model: 'Our plate model and PaddleOCR',
    picture: 'plate',
    steps: [
      FOUND,
      CUT,
      step('plate', 'Find the plate', 'Our plate model marks it and cuts it out.', 'plate'),
      step('ocr', 'Read the number', 'OCR reads one line or two. A number that does not fit the Indian pattern is thrown away.'),
      step('vahan', 'Ask for the papers', 'The number goes to Vahan. Back comes: valid, ends soon or expired. Simulated in this demo.'),
      OFFICER,
    ],
  },
  {
    id: 'wrong_side',
    name: 'Wrong side',
    short: 'Learns the direction, finds who goes against it',
    model: 'Our own rule, no extra model',
    picture: 'way',
    steps: [FRAMES, FOUND, FOLLOW, step('way', 'Learn the direction', 'The road learns its own direction from all the vehicles. Nobody draws an arrow.', 'way'), step('against', 'Find who goes against it', 'A full second against the traffic, and farther than its own height.'), OFFICER],
  },
  {
    id: 'overspeed',
    name: 'Speed',
    short: 'Metres on the road in one second',
    model: 'Lane lines and geometry',
    picture: 'speed',
    steps: [FRAMES, FOUND, FOLLOW, step('speed', 'Measure the speed', 'Lane lines have a known length, so pixels become metres. Metres in a second give km/h.', 'speed'), step('board', 'Tell the rider', 'The LED board shows the speed. It never becomes a fine.')],
  },
  {
    id: 'crash',
    name: 'Crash',
    short: 'Looks at every vehicle: crash or normal',
    model: 'Our crash model, YOLO11s',
    picture: 'crash',
    steps: [
      FRAMES,
      FOUND,
      step('crash', 'Look at each vehicle', 'Each vehicle is cut out with the road around it. Our crash model says crash or normal.', 'crash'),
      step('alert', 'Alert on the dashboard', 'The control room sees the picture and the place.'),
      step('ambulance', 'Call the ambulance', 'TRAZEAI calls the nearest one by itself and sends the location. Simulated in this demo.'),
      step('yes', 'An officer watches', 'If it was a false alarm, one click calls the ambulance back.'),
    ],
  },
]

export { VIDEO as VIDEO_STEP, VOTES as VOTES_STEP }
