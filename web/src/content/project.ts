/**
 * Public-page content. Every number here is a cited figure from PRD section 2.
 * No TRAZEAI results appear on the public page: none have been measured yet.
 */

export interface Source {
  id: number
  text: string
  url?: string
}

export const SOURCES: Source[] = [
  { id: 1, text: 'Ministry of Road Transport and Highways (MoRTH), Road Accidents in India 2024.' },
  { id: 2, text: 'Ministry of Road Transport and Highways (MoRTH), Road Accidents in India 2023.' },
  {
    id: 3,
    text: 'Liu B. et al., Helmets for preventing injury in motorcycle riders. Cochrane Database of Systematic Reviews, 2008.',
  },
  { id: 4, text: 'Reply in Parliament on uninsured vehicles, March 2023.' },
  { id: 5, text: 'Kanniyakumari Superintendent of Police, quoted in The Times of India, June 2026.' },
  {
    id: 6,
    text: "Deccan Herald: digital billboard at Bengaluru's Trinity Circle displays traffic violations in real time.",
    url: 'https://www.deccanherald.com/india/karnataka/bengaluru/big-boss-watching-digital-billboard-at-bengalurus-trinity-circle-displays-traffic-violations-in-real-time-3741955',
  },
  {
    id: 7,
    text: 'Asianet Newsable: Jaipur smart screens publicly flag traffic challan defaulters.',
    url: 'https://newsable.asianetnews.com/amp/india/viral-video-caught-on-camera-named-on-screen-jaipur-smart-screens-now-publicly-flag-traffic-challan-defaulters-watch-articleshow-ymsf22x',
  },
  {
    id: 8,
    text: "LatestLY: Gurugram's new AI traffic screen shows pending challans and expired PUC at Sohna Chowk.",
    url: 'https://www.latestly.com/india/news/gurugrams-new-ai-traffic-screen-shows-pending-challans-expired-puc-at-sohna-chowk-video-7542212.html',
  },
]

export interface Module {
  code: string
  /** Road sign that stands for the check on the project page. */
  sign: 'helmet' | 'triple' | 'speed' | 'wrong-side' | 'phone' | 'crossing' | 'crash' | 'documents' | 'board'
  name: string
  body: string
  outcome: 'review' | 'feedback' | 'engineering' | 'alert' | 'simulated' | 'experimental' | 'public'
  /** Cited figure that explains why the check is there. */
  why?: { text: string; cite: number }
}

export const OUTCOME_LABEL: Record<Module['outcome'], string> = {
  review: 'Human review before any fine',
  feedback: 'Feedback, not a fine',
  engineering: 'For engineers, not fines',
  alert: 'Alert to the control room',
  simulated: 'Simulated in this demo',
  experimental: 'Experimental, always reviewed',
  public: 'Instant public feedback',
}

export const MODULES: Module[] = [
  {
    code: 'F1',
    sign: 'helmet',
    name: 'Helmet, rider and pillion',
    body: 'Finds riders and pillions without a helmet and records which seat they were in.',
    outcome: 'review',
    why: { text: 'A helmet cuts the risk of death by 42% and of head injury by about 69%.', cite: 3 },
  },
  {
    code: 'F2',
    sign: 'triple',
    name: 'Triple riding',
    body: 'Flags three or more people on one two-wheeler, held over several frames.',
    outcome: 'review',
  },
  {
    code: 'F3',
    sign: 'speed',
    name: 'Speed',
    body: 'Measures speed on the calibrated road and shows the rider their speed on the LED board.',
    outcome: 'feedback',
    why: { text: 'Over-speeding is linked to about 70% of crashes.', cite: 2 },
  },
  {
    code: 'F4',
    sign: 'wrong-side',
    name: 'Wrong-side riding',
    body: 'Flags a vehicle that moves against the allowed direction for more than a set distance.',
    outcome: 'review',
    why: { text: 'Wrong-side driving killed 9,432 people in 2023, 5.5% of all road deaths.', cite: 2 },
  },
  {
    code: 'F5',
    sign: 'phone',
    name: 'Phone use while riding',
    body: 'Needs two cues together: a phone near the head or hand, and a matching pose.',
    outcome: 'experimental',
  },
  {
    code: 'F6',
    sign: 'crossing',
    name: 'Pedestrian safety',
    body: 'Measures near-misses at crossings and drivers who do not give way, so engineers can fix the crossing.',
    outcome: 'engineering',
    why: { text: 'One in five people killed on the road in 2024 was on foot (20.6%).', cite: 1 },
  },
  {
    code: 'F7',
    sign: 'crash',
    name: 'Crash detection and response',
    body: 'Spots a likely crash, alerts the control room, finds the nearest trauma centre and drafts the report.',
    outcome: 'alert',
    why: { text: 'Crashes are getting deadlier: 36.3 deaths per 100 crashes in 2024, up from 21.6 in 2005.', cite: 1 },
  },
  {
    code: 'F8',
    sign: 'documents',
    name: 'Vehicle documents',
    body: 'Checks insurance, registration and fitness, and PUC from the number plate.',
    outcome: 'simulated',
    why: { text: '54% of vehicles on Indian roads are uninsured, most of them two-wheelers.', cite: 4 },
  },
  {
    code: 'F9',
    sign: 'board',
    name: 'LED board',
    body: 'Shows the unsafe act and the plate for a few seconds as it happens, and thanks riders who comply.',
    outcome: 'public',
  },
]

export interface Dataset {
  need: string
  name: string
  gives: string
  licence: string
}

/** PRD section 5, verbatim facts. */
export const DATASETS: Dataset[] = [
  { need: 'Indian vehicles on CCTV', name: 'UVH-26 (IISc AIM; images from Bengaluru Safe City cameras)', gives: 'Pretrained detectors for 14 Indian vehicle classes', licence: 'Data CC BY 4.0; RT-DETR models Apache 2.0; YOLO11 models AGPL-3.0' },
  { need: 'Helmet per rider seat, rider count (test)', name: 'HELMET (Myanmar, OSF)', gives: '910 CCTV clips, 10,006 motorcycles, helmet use per seat', licence: 'CC BY 4.0' },
  { need: 'Helmet (training)', name: 'EdgeVision (Mendeley)', gives: '2,392 images: Helmet, NoHelmet, BikeWithRider', licence: 'CC BY 4.0' },
  { need: 'Wrong-side riding (test)', name: 'CATTAC wrong-way-cycling (Hugging Face)', gives: 'Labelled wrong-way cyclist video', licence: 'Apache 2.0' },
  { need: 'Number plates', name: 'IURS Number Plate Dataset (Mendeley) + PaddleOCR', gives: 'Indian plate boxes for the plate detector; OCR reads the text', licence: 'CC BY 4.0; PaddleOCR Apache 2.0' },
  { need: 'Crash (false-alarm filter)', name: 'Accident Detection from CCTV Footage (Kaggle)', gives: '990 accident / non-accident CCTV frames', licence: 'Database ODbL; frames © original authors (YouTube), training only' },
  { need: 'Crash demo clips', name: 'Wikimedia Commons CCTV clips (Yinchuan, Jilin, white van)', gives: 'Real street-camera crashes', licence: 'Public domain' },
  { need: 'Demo street scene', name: 'Kochi traffic, Wikimedia Commons (L. Shyamal)', gives: '1080p Indian road clip for speed and wrong-side demo', licence: 'CC0' },
  { need: 'Poses, faces', name: 'YOLO11-pose (Ultralytics), YuNet (OpenCV Zoo)', gives: 'Body keypoints; face blur', licence: 'AGPL-3.0; MIT' },
  { need: 'Phone use (experimental)', name: 'FPI-Det', gives: 'Face–phone interaction images, not traffic cameras', licence: 'MIT (planned)' },
]

export const DATA_GAPS =
  'There is no public Indian CCTV dataset for wrong-side riding, for phones on two-wheelers, for pedestrian near-misses, or for real night conditions. Night is trained with synthetic darkening and reported separately from real night. These modules are rule-based on top of detection and tracking, and are tested on small sets labelled by hand from public footage. Their scores will be reported with the test-set size.'

export const LEGAL_BASIS = [
  'Motor Vehicles Act, Section 136A (electronic monitoring and enforcement of road safety)',
  'Central Motor Vehicles Rules, Rule 167A',
  'S. Rajaseekaran v. Union of India (Supreme Court, 2024)',
  'Regulation 39(1), Motor Vehicles (Driving) Regulations, 2017 (giving way at pedestrian crossings)',
]

/**
 * Caption for the builder's recognition by the Kanniyakumari District SP (PRD section 3).
 * It must say what the recognition was for, so it is never read as an endorsement of TRAZEAI.
 */
export const RECOGNITION = {
  title: 'Recognition from SP Dr R. Stalin IPS, Kanniyakumari District Police',
  note: 'Given to the builder for work on the earlier team project described here. It recognises that project, not TRAZEAI. No police force has evaluated or endorsed TRAZEAI.',
  alt: 'Recognition from SP Dr R. Stalin IPS, Kanniyakumari District Police, given to the builder',
}

export const NOT_AFFILIATED =
  'TRAZEAI is an independent hackathon entry. It is not affiliated with or endorsed by any police force or government body.'
