/**
 * The planned setup on the pole: what each part does and how it is wired.
 * Prices are the ones in the video (online prices, December 2026). Nothing here has been put on a
 * road yet, and the page says so.
 */

export type PartId = 'camera' | 'lamp' | 'switch' | 'rdk' | 'router' | 'mains' | 'supply' | 'card' | 'board' | 'room'
export type WireId = 'cam' | 'lan' | 'usb' | 'ribbon' | 'router' | 'air' | 'v5' | 'v12' | 'v48' | 'mains' | 'led5'
export type WireKind = 'network' | 'ribbon' | 'low' | 'mains' | 'air'

export const WIRE_KIND: Record<WireKind, { label: string; colour: string }> = {
  network: { label: 'Network cable', colour: '#5aa9ff' },
  ribbon: { label: 'Flat ribbon', colour: '#c3cad5' },
  low: { label: '5, 12 and 48 V', colour: '#ff6f61' },
  mains: { label: '230 V', colour: '#ffab2e' },
  air: { label: '4G, no wire', colour: '#3fdb97' },
}

export interface Part {
  name: string
  /** Rupees, for the four parts in the price list. */
  price?: number
  does: string
  facts: string[]
  wires: WireId[]
}

export const PARTS: Record<PartId, Part> = {
  camera: {
    name: '4K network camera',
    price: 17249,
    does: 'Films the road. One cable carries the picture down and the power up.',
    facts: ['A normal CCTV camera, not a special plate camera', 'A camera that is already on the pole works too'],
    wires: ['cam'],
  },
  lamp: {
    name: 'Infrared night light',
    price: 1500,
    does: 'Lights the road at night. The camera sees this light, riders do not.',
    facts: ['No flash in a rider’s eyes', 'Runs on 12 V'],
    wires: ['v12'],
  },
  switch: {
    name: 'PoE switch',
    does: 'Joins the camera, the RDK and the router. It also sends power up the cable to the camera.',
    facts: ['PoE means power over the network cable', 'Runs on 48 V'],
    wires: ['cam', 'lan', 'router', 'v48'],
  },
  rdk: {
    name: 'RDK X3, 4 GB',
    price: 6216,
    does: 'The brain. All the AI models run on this small board, so no video has to leave the pole.',
    facts: ['AI chip with 5 TOPS', '4 ARM cores, 4 GB memory', '85 × 56 mm, like a bank card', '5 V and 3 A through USB-C'],
    wires: ['lan', 'usb', 'v5'],
  },
  router: {
    name: '4G router',
    does: 'Sends the alert to the control room: one small picture and the facts.',
    facts: ['No video is sent', 'Gets its power from the switch'],
    wires: ['router', 'air'],
  },
  mains: {
    name: 'Breaker and surge guard',
    does: 'The breaker cuts the power if there is a fault. The surge guard takes lightning spikes.',
    facts: ['The first thing after the 230 V line', 'Earth wire to the pole and the box'],
    wires: ['mains'],
  },
  supply: {
    name: 'Power supplies',
    does: 'Turn 230 V into what each part needs.',
    facts: ['12 V for the night light', '48 V for the PoE switch', '5 V for the RDK X3'],
    wires: ['mains', 'v5', 'v12', 'v48'],
  },
  card: {
    name: 'LED card',
    does: 'Takes the message from the RDK and tells every row of the board which dots to light.',
    facts: ['For example a Colorlight 5A-75B', 'Network cable in, flat ribbons out', 'Runs on 5 V'],
    wires: ['usb', 'ribbon', 'led5'],
  },
  board: {
    name: 'LED board, about 4 × 2 ft',
    price: 18871,
    does: 'Tells the rider right there what was wrong, and thanks the ones who wear a helmet.',
    facts: ['P10 outdoor modules, 32 × 16 dots each', 'Drawn here: 15 modules, 160 × 48 dots', 'One 5 V supply for each row'],
    wires: ['ribbon', 'led5', 'mains'],
  },
  room: {
    name: 'Control room',
    does: 'An officer opens the alert in TRAZEAI and says yes or no. Nothing becomes a fine without that.',
    facts: ['This website is that screen', 'Works in any browser'],
    wires: ['air'],
  },
}

export interface Step {
  title: string
  text: string
  parts: PartId[]
  wires: WireId[]
  /** Wires where the signal runs the other way in this step. */
  back?: WireId[]
}

export const HARDWARE_STEPS: Step[] = [
  {
    title: 'The camera sees',
    text: 'It films the road and sends the picture down one network cable. The same cable brings its power.',
    parts: ['camera', 'lamp', 'switch'],
    wires: ['cam'],
  },
  {
    title: 'The RDK X3 checks',
    text: 'The small computer finds each bike, looks at the heads and the plate, and checks the rule. The video stays here.',
    parts: ['switch', 'rdk'],
    wires: ['cam', 'lan'],
  },
  {
    title: 'The board shows it',
    text: 'The RDK sends the message to the LED card, and the board lights up while the rider is still on the road.',
    parts: ['rdk', 'card', 'board'],
    wires: ['usb', 'ribbon'],
  },
  {
    title: 'An officer decides',
    text: 'One small picture goes to the control room over 4G. The officer looks at it and says yes or no.',
    parts: ['rdk', 'switch', 'router', 'room'],
    wires: ['lan', 'router', 'air'],
    back: ['lan'],
  },
  {
    title: 'The power',
    text: '230 V comes in through a breaker and a surge guard. Small supplies turn it into 48, 12 and 5 volts.',
    parts: ['mains', 'supply', 'lamp', 'switch', 'rdk', 'board', 'card'],
    wires: ['mains', 'v5', 'v12', 'v48', 'led5'],
  },
]

export const WIRING: { kind: WireKind; from: string; to: string; cable: string; carries: string }[] = [
  { kind: 'network', from: 'Camera', to: 'PoE switch, port 1', cable: 'Outdoor Cat 6 cable', carries: 'Picture down, power up' },
  { kind: 'network', from: 'PoE switch, port 2', to: 'RDK X3, network port', cable: 'Short Cat 6 cable', carries: 'The picture in, the alert out' },
  { kind: 'network', from: 'RDK X3, USB 3.0', to: 'LED card', cable: 'USB-to-network adapter and Cat 6', carries: 'What the board should show' },
  { kind: 'ribbon', from: 'LED card, 3 outputs', to: '3 rows of LED modules', cable: '16-pin flat ribbon (HUB75)', carries: 'Which dots light up' },
  { kind: 'network', from: 'PoE switch, port 4', to: '4G router', cable: 'Short Cat 6 cable', carries: 'Alert out, power in' },
  { kind: 'low', from: '5 V supply', to: 'RDK X3, USB-C', cable: '5 V, 3 A', carries: 'Power' },
  { kind: 'low', from: '12 V supply', to: 'Night light', cable: 'Two-core cable', carries: 'Power' },
  { kind: 'low', from: '48 V supply', to: 'PoE switch', cable: 'Two-core cable', carries: 'Power for switch, camera and router' },
  { kind: 'low', from: 'Three 5 V supplies', to: 'LED modules and LED card', cable: 'Thick red and black wires', carries: 'Power, one supply for each row' },
  { kind: 'mains', from: '230 V line', to: 'Breaker, surge guard, all supplies', cable: 'Three-core cable with earth', carries: 'Power in' },
]

/** Pictures a second on the RDK X3, as measured by the maker of the board at 640 x 640. */
export const RDK_SPEED = [
  { what: 'Find vehicles and people', model: 'YOLOv5s', fps: 38.2 },
  { what: 'Find the number plate', model: 'PP-OCRv3 detection', fps: 42 },
  { what: 'Read the number plate', model: 'PP-OCRv3 reading', fps: 78.9 },
]
/** Our engine looks at this many pictures a second. */
export const NEED_FPS = 10

export const HARDWARE_SOURCES = [
  { label: 'RDK X3: ports and power (D-Robotics)', href: 'https://d-robotics.github.io/rdk_doc/en/Quick_start/hardware_introduction/rdk_x3/' },
  { label: 'RDK X3: chip and memory (shop page)', href: 'https://core-electronics.com.au/rdk-x3-arm-developer-kit-5tops-4gb.html' },
  { label: 'RDK X3: AI speed (D-Robotics model zoo)', href: 'https://github.com/D-Robotics/rdk_model_zoo/tree/rdk_x3/demos/detect' },
  { label: 'LED card (Colorlight 5A-75B)', href: 'https://cdn.shopify.com/s/files/1/0333/6047/8343/files/5A-75B-Specification_V8.0.pdf' },
  { label: 'LED module (P10, 320 × 160 mm)', href: 'https://toolboom.com/en/p10-hoozoe-320-160-ip65/' },
]
