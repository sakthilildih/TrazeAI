import type {
  AccuracyRow,
  AnalyticsQuery,
  AnalyticsSummary,
  AuditEntry,
  BoardDisplay,
  BoardPolicy,
  Calibration,
  Camera,
  CrashEvent,
  CrashReport,
  DispatchTarget,
  DocumentCheck,
  EventQuery,
  LatLon,
  LedMessage,
  NearestHospital,
  PedestrianSummary,
  RevealResult,
  StreamMessage,
  StreamStatus,
  TrazeEvent,
  Zone,
} from './types'

/** Live event stream: WebSocket in live mode, a timer in mock mode. */
export interface LiveStream {
  subscribe(handler: (msg: StreamMessage) => void): () => void
  onStatus(handler: (status: StreamStatus) => void): () => void
  status(): StreamStatus
  close(): void
}

/** Every call the dashboard makes. Implemented by the mock generator and the HTTP client. */
export interface TrazeApi {
  readonly mode: 'mock' | 'live'

  health(): Promise<{ version: string; mode: string }>

  listCameras(): Promise<Camera[]>
  saveCalibration(cameraId: string, calibration: Calibration): Promise<Camera>
  saveZones(cameraId: string, zones: Zone[]): Promise<Camera>

  listEvents(query?: EventQuery): Promise<TrazeEvent[]>
  getEvent(id: string): Promise<TrazeEvent>
  reviewEvent(id: string, decision: 'approve' | 'reject', reason?: string): Promise<TrazeEvent>
  /** Unblurs plate and face for one event. Requires a role; always writes an audit entry. */
  revealEvidence(id: string, reason: string): Promise<RevealResult>
  /** Records that revealed media was blurred again (optional audit trail completeness). */
  reblurEvidence(id: string): Promise<AuditEntry>
  listAudit(query?: { event_id?: string; limit?: number }): Promise<AuditEntry[]>

  acknowledgeCrash(id: string): Promise<CrashEvent>
  dispatchCrash(id: string, targets: DispatchTarget[]): Promise<CrashEvent>
  getCrashReport(id: string): Promise<CrashReport>
  nearestHospitals(at: LatLon, limit?: number): Promise<NearestHospital[]>

  getAnalytics(query: AnalyticsQuery): Promise<AnalyticsSummary>
  getPedestrianSummary(query: { camera_id: string; days: number }): Promise<PedestrianSummary>

  listDocumentFlags(): Promise<DocumentCheck[]>
  /** Plate in the request body, never in the URL. */
  lookupDocuments(plate: string): Promise<DocumentCheck>

  getAccuracy(): Promise<AccuracyRow[]>
  getLedMessage(boardId: string): Promise<LedMessage>
  getBoardPolicy(boardId: string): Promise<BoardPolicy>
  saveBoardPolicy(policy: BoardPolicy): Promise<BoardPolicy>
  listBoardDisplays(boardId: string, query?: { limit?: number }): Promise<BoardDisplay[]>
  /** Marks a display as a false alarm; clears it from the board if it is still showing. */
  retractBoardDisplay(displayId: string): Promise<BoardDisplay>

  stream(): LiveStream
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
    this.name = 'ApiError'
  }
}
