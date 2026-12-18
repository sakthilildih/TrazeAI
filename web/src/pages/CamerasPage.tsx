import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Crosshair, Eraser, MapPin, Plus, RotateCcw, Ruler, Save, Trash2, TriangleAlert, Undo2, VideoOff } from 'lucide-react'
import { api } from '../api'
import type { Calibration, Camera, Point, Zone, ZoneKind } from '../api/types'
import { isInstalled } from '../lib/clips'
import { setCamera, useCameras } from '../store/cameras'
import { pushToast } from '../store/toasts'
import { applyH, applyHw, checkQuad, groundDistance, homographyFrom4, invert3, rectangleGround, type Mat3, type Pt } from '../lib/homography'
import { EXAMPLE_CALIBRATION, FRAME, SIM_CAMERA, groundHomographies, projectGround } from '../lib/scene'
import { fmtDateTime, toIsoIst } from '../lib/format'
import { useElementSize } from '../lib/hooks'
import { cx } from '../lib/cx'
import empty from '../assets/stills/cctv-empty.webp'
import { Button, ProvenanceBadge, Segmented, StatusPill } from '../components/ui/primitives'

type Tool = 'calibrate' | 'measure' | 'zones'
const LETTERS = ['A', 'B', 'C', 'D'] as const
const ZONE_COLOUR: Record<ZoneKind, string> = { crossing: '#5da9ff', waiting: '#34d3a6', direction: '#f7b23b' }
const ZONE_LABEL: Record<ZoneKind, string> = { crossing: 'Crossing', waiting: 'Waiting area', direction: 'Allowed direction' }

const round1 = (p: Pt): Point => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 })

function defaultPoints(): Pt[] {
  return EXAMPLE_CALIBRATION.ground.map((g) => round1(projectGround(SIM_CAMERA, g) ?? { x: 0, y: 0 }))
}

/** Converts a pointer event to frame pixels (1920 x 1080) through the overlay's CTM. */
function toFrame(svg: SVGSVGElement, e: { clientX: number; clientY: number }): Pt {
  const m = svg.getScreenCTM()
  if (!m) return { x: 0, y: 0 }
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
  return { x: Math.max(0, Math.min(FRAME.width, p.x)), y: Math.max(0, Math.min(FRAME.height, p.y)) }
}

/** Ground grid (metres, rectangle frame) projected into the image, skipping anything past the horizon. */
function gridPaths(H: Mat3, w: number, l: number): { major: string; minor: string } {
  const G2I = invert3(H)
  if (!G2I) return { major: '', minor: '' }
  const seg = (pts: Pt[]) => {
    let d = ''
    let pen = false
    for (const g of pts) {
      const q = applyHw(G2I, g)
      const ok = q.w > 0 && q.x > -400 && q.x < FRAME.width + 400 && q.y > -200 && q.y < FRAME.height + 400
      if (!ok) {
        pen = false
        continue
      }
      d += `${pen ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`
      pen = true
    }
    return d
  }
  let major = ''
  let minor = ''
  const x0 = -6
  const x1 = w + 6
  const y0 = -8
  const y1 = l + 20
  for (let x = Math.ceil(x0); x <= x1; x += 1) {
    const pts = Array.from({ length: 24 }, (_, i) => ({ x, y: y0 + ((y1 - y0) * i) / 23 }))
    const d = seg(pts)
    if (x % 5 === 0 || Math.abs(x - w) < 1e-6) major += d
    else minor += d
  }
  for (let y = Math.ceil(y0 / 2.5) * 2.5; y <= y1; y += 2.5) {
    const pts = Array.from({ length: 16 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / 15, y }))
    const d = seg(pts)
    if (Math.abs(y % 5) < 1e-6) major += d
    else minor += d
  }
  return { major, minor }
}

/** For the simulated scene only: compares measured distances with the true geometry. */
function checkAgainstTruth(H: Mat3): { mean: number; max: number; pct: number; n: number } | null {
  const truth = groundHomographies(SIM_CAMERA)
  const ground: Pt[] = []
  for (const x of [-6, -2.5, 2.5, 6]) for (const y of [16, 24, 32, 42]) ground.push({ x, y })
  const image = ground.map((g) => applyH(truth.groundToImage, g)!).filter(Boolean)
  let sum = 0
  let max = 0
  let sumTrue = 0
  let n = 0
  for (let i = 0; i < image.length; i++)
    for (let j = i + 1; j < image.length; j++) {
      const measured = groundDistance(H, image[i], image[j])
      if (measured === null) return null
      const real = Math.hypot(ground[i].x - ground[j].x, ground[i].y - ground[j].y)
      const err = Math.abs(measured - real)
      sum += err
      sumTrue += real
      max = Math.max(max, err)
      n++
    }
  return { mean: sum / n, max, pct: (100 * sum) / sumTrue, n }
}

/* ------------------------------------------------------------ handles */

function Handle({
  p,
  label,
  colour,
  onMove,
  svgRef,
  description,
  k,
}: {
  p: Pt
  label: string
  colour: string
  onMove: (p: Pt) => void
  svgRef: React.RefObject<SVGSVGElement | null>
  description: string
  /** Frame pixels per screen pixel, so the handle keeps a constant size on screen. */
  k: number
}) {
  const dragging = useRef(false)
  const onDown = (e: ReactPointerEvent<SVGGElement>) => {
    e.stopPropagation()
    dragging.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPMove = (e: ReactPointerEvent<SVGGElement>) => {
    if (!dragging.current || !svgRef.current) return
    onMove(round1(toFrame(svgRef.current, e)))
  }
  const onUp = (e: ReactPointerEvent<SVGGElement>) => {
    dragging.current = false
    e.currentTarget.releasePointerCapture(e.pointerId)
  }
  const onKey = (e: KeyboardEvent<SVGGElement>) => {
    const step = e.shiftKey ? 10 : 1
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (!d) return
    e.preventDefault()
    onMove({ x: Math.max(0, Math.min(FRAME.width, p.x + d[0])), y: Math.max(0, Math.min(FRAME.height, p.y + d[1])) })
  }
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${description} at ${Math.round(p.x)}, ${Math.round(p.y)}. Drag, or use the arrow keys (Shift for 10 pixels).`}
      transform={`translate(${p.x} ${p.y})`}
      onPointerDown={onDown}
      onPointerMove={onPMove}
      onPointerUp={onUp}
      onKeyDown={onKey}
      className="cursor-grab outline-none [&:focus-visible>circle:first-child]:stroke-[#5da9ff] [&:focus-visible>circle:first-child]:stroke-[6]"
    >
      <circle r={16 * k} fill="transparent" stroke="transparent" />
      <circle r={8 * k} fill="rgb(13 18 21 / 0.45)" stroke={colour} strokeWidth={2 * k} />
      <circle r={1.6 * k} fill={colour} />
      <text
        x={10 * k}
        y={-9 * k}
        fill="#fff"
        stroke="#0d1215"
        strokeWidth={3 * k}
        paintOrder="stroke"
        fontSize={15 * k}
        fontWeight={800}
        fontFamily="'Archivo Variable', sans-serif"
      >
        {label}
      </text>
    </g>
  )
}

/* ------------------------------------------------------------- panels */

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13.5px] font-semibold text-fg">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[12.5px] text-fg-3">{hint}</span> : null}
    </label>
  )
}

function MatrixView({ H }: { H: Mat3 | number[] }) {
  return (
    <table className="w-full border-collapse font-mono text-[12.5px] text-fg" aria-label="Homography matrix H, row-major">
      <tbody>
        {[0, 1, 2].map((r) => (
          <tr key={r}>
            {[0, 1, 2].map((c) => (
              <td key={c} className="border border-line px-2 py-1.5 text-right tabular-nums">
                {Number(H[r * 3 + c]).toPrecision(5)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/* -------------------------------------------------------------- editor */

function CameraEditor({ camera }: { camera: Camera }) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [frameRef, frameSize] = useElementSize<HTMLDivElement>()
  const k = frameSize.width > 0 ? FRAME.width / frameSize.width : 2
  const [tool, setTool] = useState<Tool>('calibrate')
  const saved = camera.calibration
  const [pts, setPts] = useState<Pt[]>(() => (saved ? saved.image_points.map((p) => ({ ...p })) : defaultPoints()))
  const [widthM, setWidthM] = useState(() => (saved ? saved.ground_points[1].x : EXAMPLE_CALIBRATION.widthM))
  const [lengthM, setLengthM] = useState(() => (saved ? saved.ground_points[2].y : EXAMPLE_CALIBRATION.lengthM))
  const [measure, setMeasure] = useState<Pt[]>([])
  const [zones, setZones] = useState<Zone[]>(camera.zones)
  const [draft, setDraft] = useState<{ kind: ZoneKind; label: string; points: Pt[] } | null>(null)
  const [busy, setBusy] = useState(false)

  const problem = checkQuad(pts)
  const H = useMemo(
    () => (problem || widthM <= 0 || lengthM <= 0 ? null : homographyFrom4(pts, rectangleGround(widthM, lengthM))),
    [pts, widthM, lengthM, problem],
  )
  const grid = useMemo(() => (H ? gridPaths(H, widthM, lengthM) : null), [H, widthM, lengthM])
  const truth = useMemo(() => (H && camera.id === 'cam-01' ? checkAgainstTruth(H) : null), [H, camera.id])
  const dirtyCal =
    !saved ||
    saved.ground_points[1].x !== widthM ||
    saved.ground_points[2].y !== lengthM ||
    saved.image_points.some((p, i) => p.x !== pts[i].x || p.y !== pts[i].y)
  const dirtyZones = JSON.stringify(zones) !== JSON.stringify(camera.zones)
  const measured = H && measure.length === 2 ? groundDistance(H, measure[0], measure[1]) : null

  const onFrameClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current) return
    const p = round1(toFrame(svgRef.current, e))
    if (tool === 'measure') setMeasure((m) => (m.length >= 2 ? [p] : [...m, p]))
    else if (tool === 'zones' && draft) {
      const next = [...draft.points, p]
      if (draft.kind === 'direction' && next.length === 2) finishZone({ ...draft, points: next })
      else setDraft({ ...draft, points: next })
    }
  }

  const finishZone = (d: { kind: ZoneKind; label: string; points: Pt[] }) => {
    if ((d.kind === 'direction' && d.points.length !== 2) || (d.kind !== 'direction' && d.points.length < 3)) return
    setZones((z) => [...z, { id: `zone-${Date.now().toString(36)}`, kind: d.kind, label: d.label.trim() || ZONE_LABEL[d.kind], points: d.points.map(round1) }])
    setDraft(null)
  }

  const saveCalibration = async () => {
    if (!H) return
    setBusy(true)
    try {
      const cal: Calibration = {
        method: 'rectangle',
        image_points: pts.map(round1) as Calibration['image_points'],
        ground_points: rectangleGround(widthM, lengthM),
        homography: H.map((v) => Number(v.toPrecision(8))),
        created_at: toIsoIst(Date.now()),
      }
      setCamera(await api.saveCalibration(camera.id, cal))
      pushToast({ tone: 'safe', title: 'Calibration saved', body: `${camera.name}: speeds and distances now use this calibration.` })
    } catch (err) {
      pushToast({ tone: 'violation', title: 'Could not save the calibration', body: String(err) })
    } finally {
      setBusy(false)
    }
  }

  const saveZones = async () => {
    setBusy(true)
    try {
      setCamera(await api.saveZones(camera.id, zones))
      pushToast({ tone: 'safe', title: 'Zones saved', body: `${zones.length} zones on ${camera.name}.` })
    } catch (err) {
      pushToast({ tone: 'violation', title: 'Could not save zones', body: String(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-5 min-[1800px]:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented<Tool>
            label="Tool"
            value={tool}
            onChange={(t) => {
              setTool(t)
              setDraft(null)
            }}
            options={[
              { value: 'calibrate', label: <><Crosshair aria-hidden className="size-4" />Calibrate</> },
              { value: 'measure', label: <><Ruler aria-hidden className="size-4" />Measure</> },
              { value: 'zones', label: <><MapPin aria-hidden className="size-4" />Zones</> },
            ]}
          />
          <p className="text-[13.5px] text-fg-2">
            {tool === 'calibrate'
              ? 'Drag A, B, C, D onto the corners of a rectangle painted on the road.'
              : tool === 'measure'
                ? 'Click two points on the road to measure the distance between them.'
                : draft
                  ? draft.kind === 'direction'
                    ? 'Click the tail, then the head of the arrow.'
                    : 'Click the corners. Finish when the shape is closed.'
                  : 'Zones tell the engine where pedestrians cross and wait, and which way traffic may go.'}
          </p>
        </div>

        <div ref={frameRef} className="relative aspect-video w-full overflow-hidden rounded-[10px] bg-black ring-1 ring-line">
          <img src={empty} alt="" className="absolute inset-0 size-full object-cover" />
          <svg
            ref={svgRef}
            viewBox={`0 0 ${FRAME.width} ${FRAME.height}`}
            className={cx('absolute inset-0 size-full select-none', tool !== 'calibrate' && 'cursor-crosshair')}
            onClick={onFrameClick}
            role="group"
            aria-label={`Still frame of ${camera.name} with the ${tool} tool`}
          >
            {/* zones */}
            {(tool === 'zones' ? zones : tool === 'measure' ? [] : zones).map((z) =>
              z.kind === 'direction' ? (
                <g key={z.id} opacity={tool === 'zones' ? 1 : 0.35}>
                  <line x1={z.points[0].x} y1={z.points[0].y} x2={z.points[1].x} y2={z.points[1].y} stroke={ZONE_COLOUR[z.kind]} strokeWidth={2.5 * k} markerEnd="url(#cal-arrow)" />
                </g>
              ) : (
                <g key={z.id} opacity={tool === 'zones' ? 1 : 0.35}>
                  <polygon
                    points={z.points.map((p) => `${p.x},${p.y}`).join(' ')}
                    fill={ZONE_COLOUR[z.kind]}
                    fillOpacity={0.16}
                    stroke={ZONE_COLOUR[z.kind]}
                    strokeWidth={1.6 * k}
                    strokeDasharray={z.kind === 'waiting' ? `${5 * k} ${4 * k}` : undefined}
                  />
                </g>
              ),
            )}
            <defs>
              <marker id="cal-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" fill="#f7b23b" />
              </marker>
            </defs>

            {/* calibration grid + quad */}
            {tool !== 'zones' && grid ? (
              <g pointerEvents="none">
                <path d={grid.minor} fill="none" stroke="#5da9ff" strokeOpacity={0.3} strokeWidth={0.8 * k} />
                <path d={grid.major} fill="none" stroke="#5da9ff" strokeOpacity={0.65} strokeWidth={1.3 * k} />
              </g>
            ) : null}
            {tool === 'calibrate' ? (
              <>
                <polygon
                  points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill={problem ? '#ff6259' : '#5da9ff'}
                  fillOpacity={0.12}
                  stroke={problem ? '#ff6259' : '#edf1f3'}
                  strokeWidth={1.6 * k}
                  pointerEvents="none"
                />
                {pts.map((p, i) => (
                  <Handle
                    key={LETTERS[i]}
                    p={p}
                    label={LETTERS[i]}
                    colour={problem ? '#ff6259' : '#edf1f3'}
                    svgRef={svgRef}
                    description={`Calibration point ${LETTERS[i]}`}
                    k={k}
                    onMove={(q) => setPts((cur) => cur.map((c, j) => (j === i ? q : c)))}
                  />
                ))}
              </>
            ) : null}

            {/* measure */}
            {tool === 'measure' && measure.length > 0 ? (
              <g pointerEvents="none">
                {measure.length === 2 ? (
                  <line x1={measure[0].x} y1={measure[0].y} x2={measure[1].x} y2={measure[1].y} stroke="#f7b23b" strokeWidth={2 * k} />
                ) : null}
                {measure.map((p, i) => (
                  <circle key={i} cx={p.x} cy={p.y} r={5 * k} fill="#f7b23b" stroke="#0d1215" strokeWidth={1.5 * k} />
                ))}
                {measured !== null ? (
                  <text
                    x={(measure[0].x + measure[1].x) / 2 + 10 * k}
                    y={(measure[0].y + measure[1].y) / 2 - 10 * k}
                    fill="#fff"
                    stroke="#0d1215"
                    strokeWidth={4 * k}
                    paintOrder="stroke"
                    fontSize={20 * k}
                    fontWeight={800}
                    fontFamily="'Archivo Variable', sans-serif"
                  >
                    {measured.toFixed(2)} m
                  </text>
                ) : null}
              </g>
            ) : null}

            {/* zone draft */}
            {tool === 'zones' && draft && draft.points.length > 0 ? (
              <g pointerEvents="none">
                <polyline
                  points={draft.points.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="none"
                  stroke={ZONE_COLOUR[draft.kind]}
                  strokeWidth={1.6 * k}
                  strokeDasharray={`${5 * k} ${4 * k}`}
                />
                {draft.points.map((p, i) => (
                  <circle key={i} cx={p.x} cy={p.y} r={4.5 * k} fill={ZONE_COLOUR[draft.kind]} stroke="#0d1215" strokeWidth={1.5 * k} />
                ))}
              </g>
            ) : null}
          </svg>
          <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2">
            <ProvenanceBadge kind="simulation" size="sm" title="The still frame is the simulated scene. With a real camera this is a frame grabbed from the stream." />
            <span className="rounded bg-black/65 px-2 py-0.5 text-[12.5px] text-fg">Still frame from the simulated scene</span>
          </div>
        </div>
      </div>

      <aside className="grid content-start gap-4">
        {tool === 'calibrate' ? (
          <>
            <section className="panel grid gap-x-8 gap-y-4 p-5 min-[1800px]:block min-[1800px]:space-y-4 lg:grid-cols-2" aria-labelledby="cal-h">
              <div>
                <h2 id="cal-h" className="panel-title">
                  Four-point calibration
                </h2>
                <p className="mt-0.5 text-[13px] leading-snug text-fg-2">
                  Real sizes of the rectangle A B C D on the road. Lane markings work well: a lane width across, dash spacing along.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="A to B (m)" hint="Across the road">
                  <input
                    type="number"
                    step={0.1}
                    min={0.5}
                    value={widthM}
                    onChange={(e) => setWidthM(Number(e.target.value))}
                    className="tabular h-10 w-full rounded-[var(--radius-control)] border border-line-strong bg-ink-0 px-3 text-[15px] text-fg"
                  />
                </Field>
                <Field label="B to C (m)" hint="Along the road">
                  <input
                    type="number"
                    step={0.1}
                    min={0.5}
                    value={lengthM}
                    onChange={(e) => setLengthM(Number(e.target.value))}
                    className="tabular h-10 w-full rounded-[var(--radius-control)] border border-line-strong bg-ink-0 px-3 text-[15px] text-fg"
                  />
                </Field>
              </div>
              {problem ? (
                <p role="alert" className="flex items-start gap-2 text-[13.5px] text-violation">
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                  {problem === 'collinear' ? 'Three points are in a line. Spread them out.' : 'The edges cross. Go round the rectangle in order: A, B, C, D.'}
                </p>
              ) : null}
              <div>
                <p className="mb-1.5 text-[13.5px] font-semibold text-fg">H (image pixels to ground metres)</p>
                {H ? <MatrixView H={H} /> : <p className="text-[13.5px] text-fg-3">Not solvable with these points.</p>}
              </div>
              {truth ? (
                <div className="rounded-md border border-line bg-ink-0 px-3 py-2.5 text-[13px] leading-snug">
                  <p className="font-semibold text-fg">
                    Check:{' '}
                    <span className={truth.pct < 2 ? 'text-safe' : truth.pct < 5 ? 'text-warning' : 'text-violation'}>
                      {truth.mean.toFixed(2)} m mean error ({truth.pct.toFixed(1)}%)
                    </span>
                  </p>
                  <p className="mt-0.5 text-fg-2">
                    {truth.n} distances between 16 road points, against the simulated scene&apos;s true geometry. Worst {truth.max.toFixed(2)} m.
                  </p>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={RotateCcw}
                  onClick={() => {
                    setPts(defaultPoints())
                    setWidthM(EXAMPLE_CALIBRATION.widthM)
                    setLengthM(EXAMPLE_CALIBRATION.lengthM)
                  }}
                >
                  Lane-dash example
                </Button>
                {saved ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Undo2}
                    disabled={!dirtyCal}
                    onClick={() => {
                      setPts(saved.image_points.map((p) => ({ ...p })))
                      setWidthM(saved.ground_points[1].x)
                      setLengthM(saved.ground_points[2].y)
                    }}
                  >
                    Undo changes
                  </Button>
                ) : null}
                <Button size="sm" variant="primary" icon={Save} className="ml-auto" disabled={!H || !dirtyCal || busy} onClick={() => void saveCalibration()}>
                  Save calibration
                </Button>
              </div>
              <p className="text-[12.5px] text-fg-3">{saved ? `Saved ${fmtDateTime(saved.created_at)}.` : 'Not calibrated yet.'}</p>
            </section>
          </>
        ) : null}

        {tool === 'measure' ? (
          <section className="panel space-y-3 p-5" aria-labelledby="meas-h">
            <h2 id="meas-h" className="panel-title">
              Measure on the road
            </h2>
            <p className="text-[13px] leading-snug text-fg-2">
              Uses the current calibration from the Calibrate tab. Only points on the road surface measure correctly: the top of a
              vehicle is not on the ground plane.
            </p>
            <p className="flex items-baseline gap-2" aria-live="polite">
              <span className="numeral text-[48px] leading-none text-fg">{measured !== null ? measured.toFixed(2) : '--'}</span>
              <span className="text-[15px] font-semibold text-fg-2">m</span>
            </p>
            {measured !== null ? (
              <p className="text-[13px] text-fg-2">
                At {camera.frame.fps} fps, covering this in 10 frames is {((measured / (10 / camera.frame.fps)) * 3.6).toFixed(0)} km/h.
              </p>
            ) : (
              <p className="text-[13px] text-fg-3">{measure.length === 1 ? 'Click the second point.' : 'Click the first point.'}</p>
            )}
            <Button size="sm" variant="ghost" icon={Eraser} disabled={measure.length === 0} onClick={() => setMeasure([])}>
              Clear
            </Button>
          </section>
        ) : null}

        {tool === 'zones' ? (
          <section className="panel space-y-4 p-5" aria-labelledby="zones-h">
            <div>
              <h2 id="zones-h" className="panel-title">
                Zones
              </h2>
              <p className="mt-0.5 text-[13px] text-fg-2">Crossings and waiting areas drive the pedestrian module; arrows drive wrong-side detection.</p>
            </div>
            <ul className="space-y-1.5">
              {zones.map((z) => (
                <li key={z.id} className="flex items-center gap-2.5 rounded-md border border-line px-3 py-2 text-[13.5px]">
                  <span aria-hidden className="size-3 rounded-[3px]" style={{ background: ZONE_COLOUR[z.kind] }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-fg">{z.label}</span>
                    <span className="text-[12px] text-fg-3">
                      {ZONE_LABEL[z.kind]}, {z.points.length} points
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setZones((cur) => cur.filter((x) => x.id !== z.id))}
                    className="rounded p-1 text-fg-2 hover:bg-ink-2 hover:text-violation"
                    aria-label={`Delete zone ${z.label}`}
                  >
                    <Trash2 aria-hidden className="size-4" />
                  </button>
                </li>
              ))}
              {zones.length === 0 ? <li className="text-[13.5px] text-fg-3">No zones yet.</li> : null}
            </ul>

            {draft ? (
              <div className="space-y-3 rounded-md border border-info/45 bg-info/6 p-3">
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Kind">
                    <select
                      value={draft.kind}
                      onChange={(e) => setDraft({ ...draft, kind: e.target.value as ZoneKind, points: [] })}
                      className="h-9 w-full rounded-[var(--radius-control)] border border-line-strong bg-ink-0 px-2 text-[14px] text-fg"
                    >
                      {(Object.keys(ZONE_LABEL) as ZoneKind[]).map((k) => (
                        <option key={k} value={k}>
                          {ZONE_LABEL[k]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Name">
                    <input
                      value={draft.label}
                      onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                      placeholder={ZONE_LABEL[draft.kind]}
                      className="h-9 w-full rounded-[var(--radius-control)] border border-line-strong bg-ink-0 px-2 text-[14px] text-fg"
                    />
                  </Field>
                </div>
                <p className="text-[12.5px] text-fg-2">
                  {draft.points.length} point{draft.points.length === 1 ? '' : 's'} placed.
                </p>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                    Cancel
                  </Button>
                  {draft.kind !== 'direction' ? (
                    <Button size="sm" variant="secondary" disabled={draft.points.length < 3} onClick={() => finishZone(draft)}>
                      Finish shape
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : (
              <Button size="sm" variant="secondary" icon={Plus} onClick={() => setDraft({ kind: 'crossing', label: '', points: [] })}>
                Draw a zone
              </Button>
            )}

            <div className="flex items-center gap-2 border-t border-line pt-3">
              <Button size="sm" variant="ghost" icon={Undo2} disabled={!dirtyZones} onClick={() => setZones(camera.zones)}>
                Undo changes
              </Button>
              <Button size="sm" variant="primary" icon={Save} className="ml-auto" disabled={!dirtyZones || busy} onClick={() => void saveZones()}>
                Save zones
              </Button>
            </div>
          </section>
        ) : null}
      </aside>
    </div>
  )
}

/* ------------------------------------------------------------ page */

function CameraCard({ camera, selected, onSelect }: { camera: Camera; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cx(
        'w-full rounded-[10px] border px-3.5 py-3 text-left transition-colors',
        selected ? 'border-info/60 bg-info/8' : 'border-line bg-ink-1 hover:bg-ink-2',
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-[15px] font-semibold whitespace-nowrap text-fg">{camera.name}</span>
        <StatusPill
          tone={camera.status === 'online' ? 'safe' : camera.status === 'maintenance' ? 'warning' : 'neutral'}
          className="!py-0 text-[11.5px]"
        >
          {camera.status === 'online' ? 'Online' : camera.status === 'maintenance' ? 'Maintenance' : 'Offline'}
        </StatusPill>
      </span>
      <span className="mt-0.5 block text-[13px] text-fg-2">{camera.scene}</span>
      <span className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[12.5px] text-fg-3">
        <span>{camera.calibration ? 'Calibrated' : 'Not calibrated'}</span>
        <span>
          {camera.zones.length} zone{camera.zones.length === 1 ? '' : 's'}
        </span>
        <span>{camera.led_board_id ? `LED board ${camera.led_board_id.replace('led-', '')}` : 'No LED board'}</span>
        <span>{camera.speed_limit_kmh} km/h zone</span>
      </span>
    </button>
  )
}

export default function CamerasPage() {
  const cameras = useCameras()?.filter(isInstalled)
  const [selectedId, setSelectedId] = useState('cam-01')
  const camera = cameras?.find((c) => c.id === selectedId)

  return (
    <div className="grid gap-5 xl:grid-cols-[256px_minmax(0,1fr)]">
      <nav aria-label="Cameras" className="space-y-2">
        {cameras?.map((c) => (
          <CameraCard key={c.id} camera={c} selected={c.id === selectedId} onSelect={() => setSelectedId(c.id)} />
        )) ?? <p className="text-[14px] text-fg-2">Loading cameras…</p>}
        <p className="px-1 pt-1 text-[12.5px] leading-snug text-fg-3">Demo cameras. Names and places are invented; none is a real installation.</p>
      </nav>

      {camera ? (
        camera.id === 'cam-01' ? (
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h2 className="font-display text-[24px] font-semibold">{camera.name}</h2>
              <p className="text-[14px] text-fg-2">
                {camera.frame.width} x {camera.frame.height} at {camera.frame.fps} fps. Stream: {camera.stream.label}.
              </p>
            </div>
            <CameraEditor key={camera.id + (camera.calibration?.created_at ?? '')} camera={camera} />
          </div>
        ) : (
          <section className="panel flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-ink-3 text-fg-2">
              <VideoOff aria-hidden className="size-6" />
            </span>
            <h2 className="font-display text-[24px] font-semibold">{camera.name} has no frame yet</h2>
            <p className="max-w-[58ch] text-[14.5px] leading-relaxed text-fg-2">
              Calibration and zones are drawn on a still frame from the camera. This demo camera is a placeholder ({camera.stream.label}),
              so there is nothing to draw on. Demo Camera 01 shows the full workflow on the simulated scene.
            </p>
            <Button variant="secondary" onClick={() => setSelectedId('cam-01')}>
              Open Demo Camera 01
            </Button>
          </section>
        )
      ) : null}
    </div>
  )
}
