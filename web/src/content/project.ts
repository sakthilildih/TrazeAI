/**
 * Public-page content. Every number here is a cited figure, the same as in the idea document.
 * No TRAZEAI results appear on the public page: none have been measured yet.
 */

export interface Source {
  id: number
  text: string
  url?: string
}

export const SOURCES: Source[] = [
  { id: 1, text: 'Ministry of Road Transport and Highways (MoRTH), Road Accidents in India 2024.' },
  { id: 2, text: 'Ministry of Road Transport and Highways (MoRTH), Road Accidents in India 2025.', url: 'https://morth.gov.in/backend/documents/uploaded/Road%20Accidents%20in%20India%202025.pdf' },
  {
    id: 3,
    text: 'Liu B. et al., Helmets for preventing injury in motorcycle riders. Cochrane Database of Systematic Reviews, 2008.',
  },
  { id: 4, text: 'Supreme Court of India, 4 August 2026, 2026 INSC 793, page 8.', url: 'https://api.sci.gov.in/supremecourt/2025/8827/8827_2025_8_1501_72912_Judgement_04-Aug-2026.pdf' },
  { id: 5, text: 'The News Minute, 31 August 2025: Chennai to install 170 new ANPR cameras, for ₹3.74 crore.' },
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
  { id: 9, text: 'The Times of India, June 2026: price of one number plate camera, about ₹40,000.' },
  {
    id: 10,
    text: 'Government of Tamil Nadu, Budget Speech 2026-27, 5 August 2026, paragraphs 115 and 146.',
    url: 'https://images.assettype.com/dt-next/2026-08-05/q5sjjxhu/TamilNadu_Budget_2026_2027_____English___Date_05_08_2026.pdf',
  },
  {
    id: 11,
    text: 'DT Next, 27 March 2025: Tiruchy Corporation budget projects Rs 128 crore deficit (₹128.95 crore).',
    url: 'https://www.dtnext.in/news/tamilnadu/tiruchy-corporation-budget-projects-rs-128-crore-deficit-827883',
  },
  {
    id: 12,
    text: 'Dharmapuri Municipality, budget 2026-27: planned spending of its three funds, added together.',
    url: 'https://www.tnurbantree.tn.gov.in/dharmapuri/wp-content/uploads/sites/93/2026/04/DPI-BUDGET-2026-2027.pdf',
  },
  {
    id: 13,
    text: 'DT Next, 28 August 2024: four new corporations notified, 25 city corporations in Tamil Nadu.',
    url: 'https://www.dtnext.in/amp/story/news/tamilnadu/orders-issued-for-upgradation-of-municipalities-as-4-new-corporations-in-tn-801395',
  },
]

export interface Module {
  code: string
  /** Road sign that stands for the check on the project page. */
  sign: 'helmet' | 'triple' | 'speed' | 'wrong-side' | 'phone' | 'crossing' | 'crash' | 'plate' | 'documents' | 'board'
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
    why: { text: 'Over-speeding killed 1,30,134 people in 2025.', cite: 2 },
  },
  {
    code: 'F4',
    sign: 'wrong-side',
    name: 'Wrong-side riding',
    body: 'Flags a vehicle that moves against the allowed direction for more than a set distance.',
    outcome: 'review',
    why: { text: 'Wrong-side driving killed 8,751 people in 2025.', cite: 2 },
  },
  {
    code: 'F5',
    sign: 'phone',
    name: 'Phone use while riding',
    body: 'Needs two cues together: a phone near the head or hand, and a matching pose.',
    outcome: 'experimental',
    why: { text: 'Phone use killed 1,772 people in 2025.', cite: 2 },
  },
  {
    code: 'F6',
    sign: 'plate',
    name: 'Number plate',
    body: 'Finds the plate and reads it, with one line or two. The camera must be near enough.',
    outcome: 'review',
  },
  {
    code: 'F7',
    sign: 'crash',
    name: 'Crash alert and ambulance',
    body: 'The model finds the crash. TRAZEAI calls the nearest ambulance by itself and sends the location.',
    outcome: 'experimental',
    why: { text: 'Crashes are getting deadlier: 36.3 deaths per 100 crashes in 2024, up from 21.6 in 2005.', cite: 1 },
  },
  {
    code: 'F8',
    sign: 'documents',
    name: 'Insurance and FC',
    body: 'Checks insurance, fitness certificate and pollution certificate from the number plate.',
    outcome: 'simulated',
    why: { text: 'About 22% of road accidents involve a vehicle without insurance.', cite: 4 },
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

export const DATASETS: Dataset[] = [
  { need: 'Indian vehicles on CCTV', name: 'UVH-26 (IISc AIM; images from Bengaluru Safe City cameras)', gives: 'Pretrained detectors for 14 Indian vehicle classes', licence: 'Data CC BY 4.0; RT-DETR models Apache 2.0; YOLO11 models AGPL-3.0' },
  { need: 'Close pictures of riders', name: 'Road camera pictures from Tamil Nadu, used with permission', gives: 'Teaching the model that counts people on a bike, and the pictures to test on this site', licence: 'Not public. Only the samples on this site are shared' },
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
  'There is no public Indian CCTV dataset for wrong-side riding, for phones on two-wheelers, or for real night conditions. So wrong side and speed are rules on top of finding and following vehicles, and night has not been measured yet.'

export const LEGAL_BASIS = [
  'Motor Vehicles Act, Section 136A (electronic monitoring and enforcement of road safety)',
  'Central Motor Vehicles Rules, Rule 167A',
  'S. Rajaseekaran v. Union of India (Supreme Court, 2024)',
]

/**
 * Caption for the builder's recognition by the Kanniyakumari District SP.
 * It must say what the recognition was for, so it is never read as an endorsement of TRAZEAI.
 */
export const RECOGNITION = {
  title: 'Recognition from SP Dr R. Stalin IPS, Kanniyakumari District Police',
  note: 'Given to the builder for work on the earlier team project described here. It recognises that project, not TRAZEAI. No police force has evaluated or endorsed TRAZEAI.',
  alt: 'Recognition from SP Dr R. Stalin IPS, Kanniyakumari District Police, given to the builder',
}

export const NOT_AFFILIATED =
  'TRAZEAI is an independent hackathon entry. It is not affiliated with or endorsed by any police force or government body.'
