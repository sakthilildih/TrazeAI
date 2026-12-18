import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, IS_MOCK } from '../api'
import type { NearMissEvent, PedestrianSummary } from '../api/types'
import { isInstalled } from '../lib/clips'
import { useCameras } from '../store/cameras'
import { useAsync } from '../lib/hooks'
import { SEVERITY_LABEL, VEHICLE_LABEL, fmtInt, fmtShortTime, fmtDay } from '../lib/format'
import { eventHeadline } from '../lib/eventText'
import { AXIS_TICK, CHART } from '../lib/chartTheme'
import { cx } from '../lib/cx'
import { ChartCard, DataTable, LegendItem } from '../components/charts/ChartCard'
import { TooltipBox } from '../components/charts/ChartTooltip'
import { EventDetail } from '../components/events/EventDetail'
import { Dialog } from '../components/ui/Dialog'
import { ProvenanceBadge, Segmented, SelectField, StatTile, StatusPill } from '../components/ui/primitives'

type Days = '7' | '14' | '30'

/* ----------------------------------------------------------- heatmap */

/** Sequential ramp in one hue (red), dark to light, for the dark surface. */
function heat(t: number): string {
  const a = [74, 28, 30]
  const b = [255, 140, 124]
  const k = Math.min(1, Math.max(0, t)) ** 1.4
  const mix = a.map((v, i) => Math.round(v + (b[i] - v) * k))
  return `rgb(${mix[0]} ${mix[1]} ${mix[2]})`
}

function CrossingHeatmap({ s }: { s: PedestrianSummary }) {
  const { cols, rows, cell_m, x0_m, y0_m, values } = s.heatmap
  const cell = 30
  const W = cols * cell
  const H = rows * cell
  const max = Math.max(...values, 1)
  const X = (m: number) => ((m - x0_m) / cell_m) * cell
  // row 0 nearest the camera is drawn at the bottom
  const Y = (m: number) => H - ((m - y0_m) / cell_m) * cell
  const zebra: number[] = []
  for (let x = -7.6; x < 7.6; x += 1.0) if (Math.abs(x + 0.25) > 0.7) zebra.push(x)
  return (
    <figure className="m-0">
      <svg viewBox={`-34 -8 ${W + 68} ${H + 30}`} className="mx-auto block h-auto w-full max-w-[560px]" role="img" aria-label="Plan view of the crossing coloured by number of conflicts">
        {/* footpaths and carriageway */}
        <rect x={X(-8)} y={0} width={X(-7.6) - X(-8)} height={H} fill="#2b3339" />
        <rect x={X(7.6)} y={0} width={X(8) - X(7.6)} height={H} fill="#2b3339" />
        <rect x={X(-7.6)} y={0} width={X(7.6) - X(-7.6)} height={H} fill="#1b2226" />
        <rect x={X(-0.6)} y={0} width={X(0.6) - X(-0.6)} height={H} fill="#2b3339" />
        {/* zebra */}
        {zebra.map((x) => (
          <rect key={x} x={X(x)} y={Y(20)} width={X(x + 0.5) - X(x)} height={Y(16) - Y(20)} fill="#e9ede8" opacity={0.22} />
        ))}
        {/* stop lines */}
        <rect x={X(-7.6)} y={Y(14.6) - 2} width={X(-0.6) - X(-7.6)} height={4} fill="#e9ede8" opacity={0.4} />
        <rect x={X(0.6)} y={Y(21.4) - 2} width={X(7.6) - X(0.6)} height={4} fill="#e9ede8" opacity={0.4} />
        {/* cells */}
        {values.map((v, i) => {
          const c = i % cols
          const r = Math.floor(i / cols)
          const t = v / max
          if (t < 0.2) return null
          return (
            <rect
              key={i}
              x={c * cell + 1.5}
              y={H - (r + 1) * cell + 1.5}
              width={cell - 3}
              height={cell - 3}
              rx={3}
              fill={heat(t)}
            >
              <title>{`${(x0_m + (c + 0.5) * cell_m).toFixed(1)} m across, ${(y0_m + (r + 0.5) * cell_m).toFixed(1)} m along: ${v.toFixed(1)} conflicts`}</title>
            </rect>
          )
        })}
        {/* crossing outline on top of the cells */}
        <rect
          x={X(-7.6)}
          y={Y(20)}
          width={X(7.6) - X(-7.6)}
          height={Y(16) - Y(20)}
          fill="none"
          stroke="#e9ede8"
          strokeWidth={2}
          strokeDasharray="6 5"
          opacity={0.8}
        />
        <text x={X(-7.4)} y={Y(20) - 6} fill="#e9ede8" fontSize={12} fontWeight={600}>
          Zebra crossing
        </text>
        {/* direction arrows */}
        <g fill="none" stroke="#a6b3bc" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d={`M${X(-4.1)} ${Y(12.5)} V${Y(14)} M${X(-4.1) - 6} ${Y(14) + 7} L${X(-4.1)} ${Y(14)} L${X(-4.1) + 6} ${Y(14) + 7}`} />
          <path d={`M${X(4.1)} ${Y(24.5)} V${Y(23)} M${X(4.1) - 6} ${Y(23) - 7} L${X(4.1)} ${Y(23)} L${X(4.1) + 6} ${Y(23) - 7}`} />
        </g>
        <text x={-8} y={H / 2} fill="#a6b3bc" fontSize={12} textAnchor="middle" transform={`rotate(-90 -8 ${H / 2})`}>
          Footpath
        </text>
        <text x={W + 8} y={H / 2} fill="#a6b3bc" fontSize={12} textAnchor="middle" transform={`rotate(90 ${W + 8} ${H / 2})`}>
          Footpath
        </text>
        <text x={W / 2} y={H + 18} fill="#a6b3bc" fontSize={12} textAnchor="middle">
          Camera side
        </text>
      </svg>
      <figcaption className="mt-3 flex items-center justify-center gap-3 text-[12.5px] text-fg-2">
        <span>Fewer conflicts</span>
        <span aria-hidden className="h-2.5 w-40 rounded-full" style={{ background: `linear-gradient(90deg, ${heat(0.2)}, ${heat(0.6)}, ${heat(1)})` }} />
        <span>More (max {max.toFixed(0)} per square metre)</span>
      </figcaption>
    </figure>
  )
}

/* ------------------------------------------------------------- gauge */

function YieldGauge({ yielded, opportunities }: { yielded: number; opportunities: number }) {
  const p = opportunities ? yielded / opportunities : 0
  const R = 92
  const arc = (from: number, to: number) => {
    const a0 = Math.PI * (1 - from)
    const a1 = Math.PI * (1 - to)
    const x0 = 120 + R * Math.cos(a0)
    const y0 = 116 - R * Math.sin(a0)
    const x1 = 120 + R * Math.cos(a1)
    const y1 = 116 - R * Math.sin(a1)
    // a gauge arc never exceeds 180 degrees, so the large-arc flag is always 0
    return `M${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1}`
  }
  return (
    <figure className="m-0 flex flex-col items-center">
      <svg viewBox="0 0 240 136" className="block h-auto w-full max-w-[300px]" role="img" aria-label={`${Math.round(p * 100)} percent of drivers gave way`}>
        <path d={arc(0, 1)} fill="none" stroke="#223039" strokeWidth={18} strokeLinecap="round" />
        <path d={arc(0, Math.max(0.01, p))} fill="none" stroke={CHART.safe} strokeWidth={18} strokeLinecap="round" />
        <text x={120} y={104} textAnchor="middle" fill={CHART.textStrong} fontSize={46} fontWeight={700} fontFamily="'Archivo Variable', sans-serif" style={{ fontStretch: '68%' }}>
          {Math.round(p * 100)}%
        </text>
        <text x={120} y={128} textAnchor="middle" fill={CHART.text} fontSize={12.5}>
          gave way
        </text>
      </svg>
      <figcaption className="mt-2 text-center text-[13.5px] leading-snug text-fg-2">
        {fmtInt(yielded)} of {fmtInt(opportunities)} drivers who had to give way did.
        <br />
        {fmtInt(opportunities - yielded)} did not.
      </figcaption>
    </figure>
  )
}

/* ------------------------------------------------------------- page */

export default function PedestrianPage() {
  const cameras = useCameras()
  const [cameraId, setCameraId] = useState('cam-01')
  const [days, setDays] = useState<Days>('7')
  const [openId, setOpenId] = useState<string | null>(null)
  const res = useAsync(`ped-${cameraId}-${days}`, () => api.getPedestrianSummary({ camera_id: cameraId, days: Number(days) }))
  const s = res.data
  const badge = IS_MOCK ? <ProvenanceBadge kind="demo" size="sm" /> : null

  const petData = useMemo(() => (s ? s.pet_histogram.map((b) => ({ ...b, x: (b.from_s + b.to_s) / 2 })) : []), [s])
  const serious = s ? s.pet_histogram.filter((b) => b.to_s <= s.thresholds.pet_serious_s).reduce((a, b) => a + b.count, 0) : 0
  const moderate = s
    ? s.pet_histogram.filter((b) => b.from_s >= s.thresholds.pet_serious_s && b.to_s <= s.thresholds.pet_moderate_s).reduce((a, b) => a + b.count, 0)
    : 0
  const open: NearMissEvent | undefined = s?.near_misses.find((e) => e.id === openId)
  const bandColour = (x: number) => (!s ? CHART.neutral : x < s.thresholds.pet_serious_s ? CHART.serious : x < s.thresholds.pet_moderate_s ? CHART.moderate : CHART.neutral)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <SelectField
          label="Camera"
          value={cameraId}
          onChange={setCameraId}
          options={(cameras ?? []).filter((c) => c.status !== 'maintenance' && isInstalled(c)).map((c) => ({ value: c.id, label: `${c.name}, ${c.scene}` }))}
        />
        <Segmented<Days>
          label="Period"
          value={days}
          onChange={setDays}
          options={[
            { value: '7', label: '7 days' },
            { value: '14', label: '14 days' },
            { value: '30', label: '30 days' },
          ]}
        />
        <p className="ml-auto text-[13.5px] text-fg-2">For road engineers, not fines. Thresholds: PET under 1.0 s serious, under 2.0 s moderate.</p>
        {badge}
      </div>

      {res.error ? <p className="panel p-5 text-warning">Could not load: {res.error.message}</p> : null}

      <div className={cx('grid grid-cols-4 gap-5 transition-opacity', res.loading && 'opacity-60')}>
        <StatTile label="Crossings observed" value={s ? fmtInt(s.crossings_observed) : '…'} note={`Pedestrians who crossed in ${days} days`} />
        <StatTile label="Serious near-misses" value={s ? fmtInt(serious) : '…'} tone="violation" note="PET under 1.0 s" />
        <StatTile label="Moderate near-misses" value={s ? fmtInt(moderate) : '…'} tone="warning" note="PET 1.0 to 2.0 s" />
        <StatTile
          label="Drivers who gave way"
          value={s ? Math.round((100 * s.yield.yielded) / Math.max(1, s.yield.opportunities)) : '…'}
          unit="%"
          note="Regulation 39(1), Motor Vehicles (Driving) Regulations, 2017"
        />
      </div>

      {s ? (
        <>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <ChartCard
              title="Where conflicts happen"
              description="Plan view of the crossing, one square per metre. Conflicts are moments when a vehicle and a pedestrian came close in time."
              badge={badge}
              chart={<CrossingHeatmap s={s} />}
              table={
                <DataTable
                  caption="Conflicts per square metre, highest first"
                  columns={[{ label: 'Across the road (m)' }, { label: 'Along the road (m)' }, { label: 'Conflicts', align: 'right' }]}
                  rows={s.heatmap.values
                    .map((v, i) => ({ v, c: i % s.heatmap.cols, r: Math.floor(i / s.heatmap.cols) }))
                    .sort((a, b) => b.v - a.v)
                    .slice(0, 40)
                    .map(({ v, c, r }) => [
                      (s.heatmap.x0_m + (c + 0.5) * s.heatmap.cell_m).toFixed(1),
                      (s.heatmap.y0_m + (r + 0.5) * s.heatmap.cell_m).toFixed(1),
                      v.toFixed(1),
                    ])}
                />
              }
            />
            <ChartCard
              title="Giving way to pedestrians"
              description="Vehicles that reached the crossing while a pedestrian was crossing or waiting."
              badge={badge}
              chart={
                <div className="flex h-full items-center justify-center py-4">
                  <YieldGauge yielded={s.yield.yielded} opportunities={s.yield.opportunities} />
                </div>
              }
              table={
                <DataTable
                  caption="Giving way"
                  columns={[{ label: 'Outcome' }, { label: 'Vehicles', align: 'right' }]}
                  rows={[
                    ['Gave way', fmtInt(s.yield.yielded)],
                    ['Did not give way', fmtInt(s.yield.opportunities - s.yield.yielded)],
                  ]}
                />
              }
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <ChartCard
              title="Post-encroachment time"
              description="Gap between a pedestrian leaving a spot and a vehicle reaching it. Shorter is more dangerous."
              badge={badge}
              legend={
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <LegendItem colour={CHART.serious} label="Serious, under 1.0 s" />
                  <LegendItem colour={CHART.moderate} label="Moderate, 1.0 to 2.0 s" />
                  <LegendItem colour={CHART.neutral} label="2.0 s or more" />
                </div>
              }
              chart={
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={petData} margin={{ top: 22, right: 8, bottom: 4, left: -8 }} barCategoryGap={2}>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis
                        type="number"
                        dataKey="x"
                        domain={[0, 6]}
                        ticks={[0, 1, 2, 3, 4, 5, 6]}
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={{ stroke: CHART.axis }}
                        tickFormatter={(v: number) => `${v} s`}
                      />
                      <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={44} allowDecimals={false} />
                      <Tooltip
                        cursor={{ fill: 'rgb(255 255 255 / 0.04)' }}
                        content={({ active, payload }) => {
                          const b = active ? (payload?.[0]?.payload as (typeof petData)[number] | undefined) : undefined
                          return b ? (
                            <TooltipBox
                              title={`${b.from_s.toFixed(1)} to ${b.to_s.toFixed(1)} s`}
                              rows={[{ label: 'Near-misses', value: b.count, swatch: bandColour(b.x) }]}
                            />
                          ) : null
                        }}
                      />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                        {petData.map((b) => (
                          <Cell key={b.x} fill={bandColour(b.x)} />
                        ))}
                      </Bar>
                      <ReferenceLine x={s.thresholds.pet_serious_s} stroke={CHART.textStrong} strokeDasharray="4 3" label={{ value: '1.0 s', position: 'top', fill: CHART.textStrong, fontSize: 12 }} />
                      <ReferenceLine x={s.thresholds.pet_moderate_s} stroke={CHART.text} strokeDasharray="4 3" label={{ value: '2.0 s', position: 'top', fill: CHART.text, fontSize: 12 }} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              }
              table={
                <DataTable
                  caption="Near-misses by post-encroachment time"
                  columns={[{ label: 'PET' }, { label: 'Band' }, { label: 'Count', align: 'right' }]}
                  rows={s.pet_histogram.map((b) => [
                    `${b.from_s.toFixed(1)} to ${b.to_s.toFixed(1)} s`,
                    b.to_s <= s.thresholds.pet_serious_s ? 'Serious' : b.to_s <= s.thresholds.pet_moderate_s ? 'Moderate' : 'Normal',
                    b.count,
                  ])}
                />
              }
            />
            <ChartCard
              title="Near-misses by hour"
              description="When serious and moderate conflicts happen, over the whole period."
              badge={badge}
              legend={
                <div className="flex gap-4">
                  <LegendItem colour={CHART.serious} label="Serious" />
                  <LegendItem colour={CHART.moderate} label="Moderate" />
                </div>
              }
              chart={
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={s.by_hour} margin={{ top: 22, right: 8, bottom: 4, left: -8 }} barCategoryGap={3}>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis
                        dataKey="hour"
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={{ stroke: CHART.axis }}
                        interval={2}
                        tickFormatter={(h: number) => String(h).padStart(2, '0')}
                      />
                      <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={44} allowDecimals={false} />
                      <Tooltip
                        cursor={{ fill: 'rgb(255 255 255 / 0.04)' }}
                        content={({ active, payload }) => {
                          const h = active ? (payload?.[0]?.payload as PedestrianSummary['by_hour'][number] | undefined) : undefined
                          return h ? (
                            <TooltipBox
                              title={`${String(h.hour).padStart(2, '0')}:00 to ${String(h.hour + 1).padStart(2, '0')}:00`}
                              rows={[
                                { label: 'Serious', value: h.serious, swatch: CHART.serious },
                                { label: 'Moderate', value: h.moderate, swatch: CHART.moderate },
                              ]}
                            />
                          ) : null
                        }}
                      />
                      <Bar dataKey="serious" stackId="a" fill={CHART.serious} stroke={CHART.surface} strokeWidth={1} isAnimationActive={false} />
                      <Bar dataKey="moderate" stackId="a" fill={CHART.moderate} stroke={CHART.surface} strokeWidth={1} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              }
              table={
                <DataTable
                  caption="Near-misses by hour"
                  columns={[{ label: 'Hour' }, { label: 'Serious', align: 'right' }, { label: 'Moderate', align: 'right' }]}
                  rows={s.by_hour.map((h) => [`${String(h.hour).padStart(2, '0')}:00`, h.serious, h.moderate])}
                />
              }
            />
          </div>

          <section aria-labelledby="nm-h" className="panel">
            <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
              <div>
                <h2 id="nm-h" className="panel-title">
                  Recent near-misses
                </h2>
                <p className="mt-0.5 text-[13px] text-fg-2">Open one to see the evidence frame and the measurements.</p>
              </div>
              {badge}
            </div>
            <table className="w-full border-collapse text-left text-[14px]">
              <thead>
                <tr className="border-y border-line text-[12.5px] text-fg-2">
                  <th scope="col" className="px-5 py-2 font-semibold">When</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Vehicle</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">Speed</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">PET</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">Min TTC</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Severity</th>
                  <th scope="col" className="px-5 py-2">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {s.near_misses.slice(0, 12).map((e) => (
                  <tr key={e.id} className="border-b border-line last:border-0">
                    <td className="tabular px-5 py-2.5 text-fg">
                      {fmtDay(e.ts)}, {fmtShortTime(e.ts)}
                    </td>
                    <td className="px-3 py-2.5 text-fg-2">{VEHICLE_LABEL[e.details.vehicle_cls]}</td>
                    <td className="tabular px-3 py-2.5 text-right text-fg">{e.details.speed_kmh} km/h</td>
                    <td className="tabular px-3 py-2.5 text-right text-fg">{e.details.pet_s.toFixed(2)} s</td>
                    <td className="tabular px-3 py-2.5 text-right text-fg">{e.details.min_ttc_s.toFixed(2)} s</td>
                    <td className="px-3 py-2.5">
                      <StatusPill tone={e.details.severity === 'serious' ? 'violation' : e.details.severity === 'moderate' ? 'warning' : 'neutral'} className="!py-0 text-[11.5px]">
                        {SEVERITY_LABEL[e.details.severity]}
                      </StatusPill>
                    </td>
                    <td className="px-5 py-2 text-right">
                      <button type="button" className="link text-[13.5px]" onClick={() => setOpenId(e.id)}>
                        Open<span className="sr-only"> {eventHeadline(e)}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      ) : res.loading ? (
        <p className="panel p-6 text-[14px] text-fg-2">Loading pedestrian data…</p>
      ) : null}

      <Dialog open={!!open} onClose={() => setOpenId(null)} title={open ? eventHeadline(open) : 'Near-miss'} hideTitle width={940}>
        {open ? <EventDetail event={open} inDialog /> : null}
      </Dialog>
    </div>
  )
}
