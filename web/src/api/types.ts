/**
 * TRAZEAI API contract, v1.
 * Keep in sync with docs/API_CONTRACT.md (the prose version of these types).
 * All times are ISO-8601 strings with offset (e.g. "2026-12-15T09:41:07+05:30").
 * All image coordinates are source-frame pixels; ground coordinates are metres.
 */

export type IsoTime = string
export type IsoDate = string // YYYY-MM-DD

/* ------------------------------------------------------------------ events */

export const EVENT_TYPES = [
  'no_helmet',
  'triple_riding',
  'overspeed',
  'wrong_side',
  'phone_use',
  'near_miss',
  'fail_to_yield',
  'crash',
  'document_expired',
] as const
export type EventType = (typeof EVENT_TYPES)[number]

/** Event types that enter the human review queue (no fine without approval). */
export const REVIEWABLE_TYPES: readonly EventType[] = [
  'no_helmet',
  'triple_riding',
  'wrong_side',
  'phone_use',
  'document_expired',
]

export type Seat = 'rider' | 'pillion1' | 'pillion2'
export type ReviewStatus = 'pending' | 'approved' | 'rejected' | 'not_required'
export type VehicleClass =
  | 'two_wheeler'
  | 'three_wheeler'
  | 'car'
  | 'bus'
  | 'truck'
  | 'lcv'
  | 'bicycle'
  | 'other'
export type ObjectClass = VehicleClass | 'person'
export type Severity = 'serious' | 'moderate' | 'normal'
export type Role = 'system' | 'viewer' | 'reviewer' | 'operator' | 'supervisor'

export interface Plate {
  /** Always present. State + RTO district only, rest masked: "TN 74 •• ••••". */
  masked: string
  /** Full text. Only returned by the reveal endpoint, never in list/detail responses. */
  text?: string | null
  /** OCR confidence after voting across the track (0..1). */
  read_confidence: number
  /** Number of frames that voted for this reading. */
  frames_voted: number
}

export interface Evidence {
  /** Blurred snapshot (faces + plates blurred server-side). */
  snapshot_url: string
  /** Blurred 10 s clip around the event, if available. */
  clip_url: string | null
  /** Blurred plate crop, if a plate was read. */
  plate_crop_url: string | null
  /** List/detail media is always blurred; unblurred media needs POST /reveal. */
  blurred: true
  /** The riders close up, if the engine cut one out. */
  close_up_url?: string | null
  /** A small picture of the riders for the LED board. */
  board_url?: string | null
  /** Where the vehicle is in the snapshot, as parts of its width and height: x1, y1, x2, y2. */
  subject_box?: [number, number, number, number] | null
  /** Who made the video the picture comes from. */
  credit?: string
  /** A crash as a short row of pictures, in order. */
  moments?: EvidenceMoment[]
}

export interface EvidenceMoment {
  url: string
  label: string
  /** What to look at, as parts of the picture's width and height, and its name. */
  box?: [number, number, number, number]
  mark?: string
}

export type AuditAction =
  | 'created'
  | 'revealed'
  | 'reblurred'
  | 'approved'
  | 'rejected'
  | 'acknowledged'
  | 'dispatched'
  | 'report_generated'
  /** Shown on the public LED board (see BoardDisplay for exactly what). */
  | 'board_displayed'
  /** An officer retracted a board display and marked it a false alarm. */
  | 'board_retracted'
  /** Graduated response after approval (simulated in every demo build). */
  | 'sms_warning'
  | 'echallan'

export interface AuditEntry {
  id: string
  at: IsoTime
  actor: string
  role: Role
  action: AuditAction
  event_id: string
  note?: string
}

export interface Review {
  status: ReviewStatus
  by?: string
  at?: IsoTime
  reason?: string
}

/** Track-level voting: a decision is never made from a single frame. */
export interface TrackVotes {
  frames: number
  agreeing: number
}

export interface NoHelmetDetails {
  seat: Seat
  helmet_state: 'no_helmet' | 'improper'
  riders_on_vehicle: number
}
export interface TripleRidingDetails {
  riders: number
  min_frames: number
}
/** Speed is feedback, not a fine (review.status = not_required). */
export interface OverspeedDetails {
  speed_kmh: number
  limit_kmh: number
  led_message: string
}
export interface WrongSideDetails {
  distance_m: number
  /** 'learned' when the direction came from the traffic itself. */
  zone_id: string
  /** How many other vehicles showed the direction. */
  learned_from?: number
  heading_error_deg: number
}
/** Experimental: always sent to human review. */
export interface PhoneUseDetails {
  experimental: true
  cues: {
    phone_near_head_or_hand: boolean
    pose_hand_at_ear: boolean
    pose_head_tilt: boolean
  }
}
/** For engineers, not fines. */
export interface NearMissDetails {
  pet_s: number
  min_ttc_s: number
  severity: Severity
  vehicle_cls: VehicleClass
  crossing_zone_id: string
  speed_kmh: number
}
/** Regulation 39(1), Motor Vehicles (Driving) Regulations, 2017. For engineers, not fines. */
export interface FailToYieldDetails {
  crossing_zone_id: string
  pedestrian_state: 'crossing' | 'waiting'
  speed_kmh: number
  slowed: boolean
}

export type CrashSignalKind =
  | 'sudden_stop'
  | 'stillness'
  | 'track_collision'
  | 'fallen_two_wheeler'
  | 'person_down'
  | 'crowd_forming'
  | 'traffic_diverting'
  | 'video_classifier'

export interface CrashSignal {
  kind: CrashSignalKind
  /** 0..1 strength of the signal. */
  value: number
  fired: boolean
}

export type CrashAlertStatus = 'new' | 'acknowledged' | 'dispatched' | 'closed'
export type DispatchTarget = '108' | '112' | 'police'

export interface DispatchRecord {
  target: DispatchTarget
  channel: 'webhook' | 'telegram'
  at: IsoTime
  /** True in every demo build: no real 108/112/police integration exists. */
  simulated: true
  status: 'sent' | 'failed'
}

export interface InvolvedVehicle {
  track_id: number
  cls: VehicleClass
  plate: Plate | null
  documents: DocumentCheck | null
}

export interface LatLon {
  lat: number
  lon: number
}

/** The ambulance that took the call. Simulated in every demo build. */
export interface AmbulanceCall {
  id: string
  name: string
  called_at: IsoTime
  accepted_at: IsoTime
  /** Road route from where it stood to the crash. */
  to_crash: RouteResult
  hospital: { id: string; name: string }
  to_hospital: RouteResult
  simulated: true
}

export interface CrashDetails {
  /** Fused crash score 0..1 (signals + video classifier). */
  score: number
  signals: CrashSignal[]
  detected_at: IsoTime
  /** When the alert reached the control room. Target: within 5 s of detection. */
  alerted_at: IsoTime
  location: LatLon
  persons_down: number
  vehicles: InvolvedVehicle[]
  alert: {
    status: CrashAlertStatus
    acknowledged_at?: IsoTime
    acknowledged_by?: string
    report_generated_at?: IsoTime
  }
  dispatch: DispatchRecord[]
  /** Set once the nearest ambulance has been called. */
  ambulance?: AmbulanceCall
}

export interface DocumentExpiredDetails {
  simulated: boolean
  expired: DocumentKind[]
}

interface EventBase<T extends EventType, D> {
  id: string
  type: T
  camera_id: string
  /** Time of the decision (end of the voting window). */
  ts: IsoTime
  /** Track-level confidence 0..1. */
  confidence: number
  track_id: number | null
  vehicle: { cls: VehicleClass; plate: Plate | null } | null
  evidence: Evidence
  review: Review
  votes: TrackVotes | null
  /** F8 document check for the vehicle (simulated Vahan in the demo). */
  documents: DocumentCheck | null
  audit: AuditEntry[]
  details: D
}

export type NoHelmetEvent = EventBase<'no_helmet', NoHelmetDetails>
export type TripleRidingEvent = EventBase<'triple_riding', TripleRidingDetails>
export type OverspeedEvent = EventBase<'overspeed', OverspeedDetails>
export type WrongSideEvent = EventBase<'wrong_side', WrongSideDetails>
export type PhoneUseEvent = EventBase<'phone_use', PhoneUseDetails>
export type NearMissEvent = EventBase<'near_miss', NearMissDetails>
export type FailToYieldEvent = EventBase<'fail_to_yield', FailToYieldDetails>
export type CrashEvent = EventBase<'crash', CrashDetails>
export type DocumentExpiredEvent = EventBase<'document_expired', DocumentExpiredDetails>

export type TrazeEvent =
  | NoHelmetEvent
  | TripleRidingEvent
  | OverspeedEvent
  | WrongSideEvent
  | PhoneUseEvent
  | NearMissEvent
  | FailToYieldEvent
  | CrashEvent
  | DocumentExpiredEvent

export interface EventQuery {
  types?: EventType[]
  camera_id?: string
  status?: ReviewStatus[]
  since?: IsoTime
  limit?: number
}

export interface RevealResult {
  /** The event with vehicle.plate.text filled in. */
  event: TrazeEvent
  /** Short-lived URLs to unblurred media. */
  media: { snapshot_url: string; plate_crop_url: string | null; expires_at: IsoTime }
  audit: AuditEntry
}

/* --------------------------------------------------------------- documents */

export type DocumentKind = 'insurance' | 'registration_fitness' | 'puc'
export type DocStatus = 'valid' | 'expiring' | 'expired' | 'unknown'

export interface DocumentValidity {
  kind: DocumentKind
  valid_until: IsoDate | null
  status: DocStatus
}

export interface DocumentCheck {
  /** "simulated_vahan" in every demo build. */
  source: 'simulated_vahan' | 'vahan'
  simulated: boolean
  checked_at: IsoTime
  plate_masked: string
  vehicle_cls: VehicleClass
  documents: DocumentValidity[]
}

/* ----------------------------------------------------------------- cameras */

export interface Point {
  x: number
  y: number
}

export interface Calibration {
  method: 'rectangle'
  /** Four image points A, B, C, D (clockwise or anticlockwise around a road rectangle). */
  image_points: [Point, Point, Point, Point]
  /** Matching ground points in metres: A=(0,0), B=(w,0), C=(w,l), D=(0,l). */
  ground_points: [Point, Point, Point, Point]
  /** 3x3 homography, row-major, image px -> ground m (h33 = 1). */
  homography: number[]
  created_at: IsoTime
}

export type ZoneKind = 'crossing' | 'waiting' | 'direction'

export interface Zone {
  id: string
  kind: ZoneKind
  label: string
  /** crossing / waiting: polygon (>= 3 image points). direction: [tail, head] arrow of allowed travel. */
  points: Point[]
}

export interface Camera {
  id: string
  /** Demo builds always use "Demo Camera NN" names: nothing implies a real deployment. */
  name: string
  lat: number
  lon: number
  status: 'online' | 'offline' | 'maintenance'
  scene: string
  stream: {
    kind: 'rtsp' | 'file'
    label: string
    /**
     * True when the source is a public sample clip (stock or dataset footage). Faces and plates are
     * then always masked on the board and in the UI, whatever the board policy says, and reveal is
     * refused.
     */
    public_sample?: boolean
  }
  frame: { width: number; height: number; fps: number }
  speed_limit_kmh: number
  calibration: Calibration | null
  zones: Zone[]
  led_board_id: string | null
}

/* ------------------------------------------------------- hospitals, routes */

export interface Hospital {
  id: string
  name: string
  lat: number
  lon: number
  trauma_centre: boolean
}

export interface RouteResult {
  distance_km: number
  duration_min: number
  /** The same in seconds, when it is known that well. */
  duration_s?: number
  /** [lat, lon] pairs. */
  geometry: [number, number][]
  source: 'osrm' | 'straight_line'
}

export interface NearestHospital extends Hospital {
  route: RouteResult
}

/** An ambulance that is free, with its road route to the crash. */
export interface NearestAmbulance {
  id: string
  name: string
  lat: number
  lon: number
  route: RouteResult
}

export interface CrashReport {
  id: string
  generated_at: IsoTime
  generated_by: string
  event: CrashEvent
  camera: Pick<Camera, 'id' | 'name' | 'lat' | 'lon' | 'scene' | 'speed_limit_kmh'>
  hospitals: NearestHospital[]
  /** Services that are simulated in this build (e.g. "Vahan", "108/112 dispatch"). */
  simulated_services: string[]
  demo: boolean
}

/* ---------------------------------------------------------------- accuracy */

/** What a test found for one check. Never a made-up number: what was not measured says so. */
export interface AccuracyRow {
  id: string
  name: string
  /** tested: counted on labelled video. estimate: measured, but not compared with a reference. not_ready: tested and too weak. */
  status: 'tested' | 'estimate' | 'not_ready'
  tested_on: string
  /** Alerts that were right, out of all alerts. */
  right?: [number, number]
  /** Real cases that were caught, out of all real cases. */
  caught?: [number, number]
  /** The same for only the surest alerts: the ones the LED board may show. */
  board_right?: [number, number]
  /** The result in one or two sentences. */
  says: string
}

/* --------------------------------------------------------------- LED board */

export type LedTone = 'red' | 'amber' | 'green'
export type LedKind = 'violation' | 'speed' | 'yield' | 'hazard' | 'nudge' | 'idle'

export interface LedMessage {
  board_id: string
  lines: string[]
  tone: LedTone
  kind: LedKind
  event_id?: string
  /** True when the numbers on the board come from demo data. */
  demo?: boolean
  /** Optional full-colour photo panel beside the text (violation snapshot). */
  photo?: { event_id?: string; url?: string; faces: 'blurred' | 'visible' } | null
  /** Id of the BoardDisplay log entry for this message, when it came from an event. */
  display_id?: string
}

/* ------------------------------------------------------- board policy + log */

export type PlateDisplay = 'full' | 'partial' | 'hidden'
export type PhotoDisplay = 'off' | 'faces_blurred' | 'faces_visible'
export type ResponseMode = 'board_only' | 'board_sms' | 'board_sms_echallan'

/** What the public board may show, and what happens after a reviewer approves a violation. */
export interface BoardPolicy {
  board_id: string
  /** full: "TN 74 AB 3597"; partial: "TN 74 •• 3597"; hidden: no plate on the board. */
  plate: PlateDisplay
  /** faces_visible is for police policy only and is never the default. */
  photo: PhotoDisplay
  /** Show only after track-level voting and a confidence threshold. */
  require_confirmation: boolean
  min_vote_frames: number
  min_confidence: number
  /** Seconds each violation stays on the board. */
  display_seconds: number
  /** Violations waiting to be shown; older ones are dropped beyond this. */
  queue_limit: number
  /** Graduated response after approval. Fines are optional. */
  response_mode: ResponseMode
  /** Repeat offenders move up one response level. */
  escalate_repeat_offenders: boolean
  updated_at: IsoTime
  updated_by: string
}

export interface BoardDisplay {
  id: string
  board_id: string
  camera_id: string
  event_id: string | null
  /** When the message went on the board (or was held back). */
  at: IsoTime
  status: 'shown' | 'held' | 'retracted'
  /** Exactly what the board showed, line by line. */
  lines: string[]
  tone: LedTone
  kind: LedKind
  /** Effective plate and photo modes after every override. */
  plate: PlateDisplay | 'masked'
  photo: PhotoDisplay
  /** Why the policy was overridden, e.g. public sample footage. */
  override?: 'public_sample_footage'
  /** Why a message was held back instead of shown. */
  held_reason?: string
  retracted?: { at: IsoTime; by: string; reason: 'false_alarm' }
  /** True for every entry produced by the demo build. */
  demo: boolean
}

/* ------------------------------------------------------------- live stream */

export type StreamMessage =
  | { kind: 'event.created'; data: TrazeEvent }
  | { kind: 'event.updated'; data: TrazeEvent }
  | { kind: 'led.message'; data: LedMessage }
  | { kind: 'board.display'; data: BoardDisplay }
  | { kind: 'camera.status'; data: { camera_id: string; status: Camera['status'] } }
  | { kind: 'heartbeat'; data: { at: IsoTime } }

export type StreamStatus = 'mock' | 'connecting' | 'open' | 'closed'

/* ---------------------------------------------------- detections (overlay) */

export type HelmetState = 'helmet' | 'no_helmet' | 'improper' | 'unknown'

export type OverlayFlag =
  | 'no_helmet'
  | 'triple_riding'
  | 'overspeed'
  | 'wrong_side'
  | 'phone_use'
  | 'near_miss'
  | 'fail_to_yield'
  | 'crash_candidate'
  | 'compliant'

export interface RiderHead {
  seat: Seat
  helmet: HelmetState
  bbox?: [number, number, number, number]
}

export interface DetectedObject {
  track_id: number
  cls: ObjectClass
  /** [x1, y1, x2, y2] in source pixels. */
  bbox: [number, number, number, number]
  conf: number
  speed_kmh?: number | null
  riders?: RiderHead[]
  flags?: OverlayFlag[]
  /** Optional voting progress for a pending decision. */
  vote?: { frames: number; agreeing: number; needed: number }
  event_ids?: string[]
  /**
   * Faces and plates in source pixels. The UI always masks these regions on public sample footage;
   * when absent it masks heads and the lower-middle of vehicles by rule of thumb.
   */
  privacy_boxes?: [number, number, number, number][]
}

export interface DetectionFrame {
  /** Seconds from the start of the video (presentation time). */
  t: number
  objects: DetectedObject[]
}

export interface DetectionsFile {
  schema: 'trazeai.detections/v1'
  camera_id: string
  /** True when the file was produced by the simulator rather than the video engine. */
  simulated: boolean
  source: {
    name: string
    width: number
    height: number
    fps: number
    duration_s: number
    /** True when faces and plates are already blurred in the video itself. */
    masked?: boolean
    place?: string
    credit?: string
    page?: string
    licence?: string
    speed_limit_kmh?: number
  }
  /** When the engine went through the video. */
  made_at?: string
  /** Violations the engine decided on, in the order they happen. */
  events?: ClipEvent[]
  /** Number plates the engine read. Only in our own videos, where the owners agreed. */
  plates?: ClipPlate[]
  frames: DetectionFrame[]
}

/** A number plate read in a recorded clip, with the papers found for it. */
export interface ClipPlate {
  id: string
  /** Seconds from the start of the clip, when enough pictures agreed on the number. */
  t: number
  track_id: number
  cls: VehicleClass
  text: string
  confidence: number
  votes: TrackVotes
  picture: string
  close_up: string
  board: string
  /** Close-up of the plate itself. */
  plate_picture: string
  box: [number, number, number, number]
  /** Valid until, from the made-up register in engine/register.json. */
  papers: Record<DocumentKind, IsoDate>
}

/** One violation found by the engine in a recorded clip (engine/run.py). */
export type ClipEvent = {
  id: string
  /** Seconds from the start of the clip, when enough pictures agreed. */
  t: number
  track_id: number
  cls: VehicleClass
  confidence: number
  votes: TrackVotes
  /** File names beside the detections file. */
  picture: string
  close_up: string
  board: string
  box: [number, number, number, number]
} & (
  | { type: 'no_helmet'; details: NoHelmetDetails }
  | { type: 'triple_riding'; details: TripleRidingDetails }
  | { type: 'wrong_side'; details: WrongSideDetails }
  | { type: 'phone_use'; details: PhoneUseDetails }
  | { type: 'overspeed'; details: OverspeedDetails }
)
