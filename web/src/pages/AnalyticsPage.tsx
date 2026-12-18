import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import L from 'leaflet'
import { CircleMarker, MapContainer, TileLayer, Tooltip as MapTooltip } from 'react-leaflet'
import { api, IS_MOCK } from '../api'
import type { AnalyticsSummary, Camera } from '../api/types'
import { isInstalled } from '../lib/clips'
import { cameraName, useCameras } from '../store/cameras'
import { useAsync } from '../lib/hooks'
import { EVENT_LABEL, fmtDay, fmtInt } from '../lib/format'
import { AXIS_TICK, CHART } from '../lib/chartTheme'
import { cx } from '../lib/cx'
import { ChartCard, DataTable, LegendItem } from '../components/charts/ChartCard'
import { TooltipBox } from '../components/charts/ChartTooltip'
import { ProvenanceBadge, Segmented, SelectField, StatTile } from '../components/ui/primitives'

type Days = '7' | '14' | '30'

function HotspotMap({ hotspots, cameras }: { hotspots: AnalyticsSummary['hotspots']; cameras: Camera[] }) {
  const max = Math.max(...hotspots.map((h) => h.events), 1)
  const pts = hotspots
    .map((h) => ({ h, c: cameras.find((c) => c.id === h.camera_id) }))
    .filter((x): x is { h: AnalyticsSummary['hotspots'][number]; c: Camera } => !!x.c)
  const bounds = L.latLngBounds(pts.length ? pts.map(({ c }) => [c.lat, c.lon] as [number, number]) : [[13.0, 80.2], [13.1, 80.27]])
  return (
    <div className="map-dark h-[300px] overflow-hidden rounded-[10px] ring-1 ring-line">
      <MapContainer bounds={bounds} boundsOptions={{ padding: [44, 44] }} scrollWheelZoom={false} className="size-full" aria-label="Map of event hotspots by camera">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        {pts.map(({ h, c }) => (
          <CircleMarker
            key={c.id}
            center={[c.lat, c.lon]}
            radius={8 + 22 * Math.sqrt(h.events / max)}
            pathOptions={{ color: '#f3f6f7', weight: 1.5, fillColor: CHART.serious, fillOpacity: 0.55 }}
          >
            <MapTooltip direction="top">
              {c.name}: {fmtInt(h.events)} events
            </MapTooltip>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}

export default function AnalyticsPage() {
  const cameras = useCameras()?.filter(isInstalled)
  const [cameraId, setCameraId] = useState('all')
  const [days, setDays] = useState<Days>('14')
  const res = useAsync(`an-${cameraId}-${days}`, () =>
    api.getAnalytics({ days: Number(days) as 7 | 14 | 30, camera_id: cameraId === 'all' ? undefined : cameraId }),
  )
  const a = res.data
  const badge = IS_MOCK ? <ProvenanceBadge kind="demo" size="sm" /> : null

  const daily = useMemo(
    () => (a ? a.compliance_daily.map((d, i) => ({ ...d, pct: (100 * d.helmeted) / Math.max(1, d.riders), partial: i === a.compliance_daily.length - 1 })) : []),
    [a],
  )
  const speed = useMemo(() => (a ? a.speed_histogram.map((b) => ({ ...b, x: (b.from_kmh + b.to_kmh) / 2 })) : []), [a])
  const vehicles = speed.reduce((s, b) => s + b.count, 0)
  const over = a ? speed.filter((b) => b.from_kmh >= a.speed_limit_kmh).reduce((s, b) => s + b.count, 0) : 0
  const totalEvents = a ? a.by_type.reduce((s, t) => s + t.count, 0) : 0
  const peak = a ? a.peak_hours.reduce((m, h) => (h.events > m.events ? h : m), a.peak_hours[0]) : null
  const compliance = a ? (100 * a.helmeted_riders) / Math.max(1, a.riders_counted) : 0
  const minPct = daily.length ? Math.floor(Math.min(...daily.map((d) => d.pct)) / 5) * 5 - 5 : 70

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <SelectField
          label="Camera"
          value={cameraId}
          onChange={setCameraId}
          options={[{ value: 'all', label: 'All cameras' }, ...(cameras ?? []).map((c) => ({ value: c.id, label: c.name }))]}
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
        <p className="ml-auto text-[13.5px] text-fg-2">Counts from the cameras only. Not a survey of the whole city.</p>
        {badge}
      </div>

      {res.error ? <p className="panel p-5 text-warning">Could not load: {res.error.message}</p> : null}

      <div className={cx('grid grid-cols-4 gap-5 transition-opacity', res.loading && 'opacity-60')}>
        <StatTile label="Riders counted" value={a ? fmtInt(a.riders_counted) : '…'} note={`Two-wheeler riders and pillions, ${days} days`} />
        <StatTile label="Wore a helmet" value={a ? compliance.toFixed(1) : '…'} unit="%" tone="safe" note={a ? `${fmtInt(a.helmeted_riders)} riders` : undefined} />
        <StatTile
          label={`Over the ${a?.speed_limit_kmh ?? 40} km/h limit`}
          value={a ? ((100 * over) / Math.max(1, vehicles)).toFixed(1) : '…'}
          unit="%"
          tone="warning"
          note="Of vehicles with a measured speed"
        />
        <StatTile label="Events decided" value={a ? fmtInt(totalEvents) : '…'} note={peak ? `Busiest hour ${String(peak.hour).padStart(2, '0')}:00` : undefined} />
      </div>

      {a ? (
        <>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <ChartCard
              title="Helmet compliance by day"
              description="Share of counted riders wearing a helmet. Today is still counting."
              badge={badge}
              chart={
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={daily} margin={{ top: 12, right: 16, bottom: 4, left: -6 }}>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis dataKey="date" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.axis }} tickFormatter={(d: string) => fmtDay(d)} minTickGap={24} />
                      <YAxis
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={false}
                        width={48}
                        domain={[Math.max(0, minPct), 100]}
                        ticks={Array.from({ length: Math.floor((100 - Math.max(0, minPct)) / 5) + 1 }, (_, i) => Math.max(0, minPct) + i * 5)}
                        tickFormatter={(v: number) => `${v}%`}
                      />
                      <Tooltip
                        cursor={{ stroke: CHART.axis, strokeWidth: 1 }}
                        content={({ active, payload }) => {
                          const d = active ? (payload?.[0]?.payload as (typeof daily)[number] | undefined) : undefined
                          return d ? (
                            <TooltipBox
                              title={`${fmtDay(d.date)}${d.partial ? ' (so far)' : ''}`}
                              rows={[
                                { label: 'Wore a helmet', value: `${d.pct.toFixed(1)}%`, swatch: CHART.info },
                                { label: 'Riders counted', value: fmtInt(d.riders) },
                              ]}
                            />
                          ) : null
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="pct"
                        stroke={CHART.info}
                        strokeWidth={2}
                        dot={{ r: 3.5, fill: CHART.info, stroke: CHART.surface, strokeWidth: 2 }}
                        activeDot={{ r: 5, fill: CHART.info, stroke: CHART.surface, strokeWidth: 2 }}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              }
              table={
                <DataTable
                  caption="Helmet compliance by day"
                  columns={[{ label: 'Day' }, { label: 'Riders', align: 'right' }, { label: 'Wore a helmet', align: 'right' }, { label: 'Share', align: 'right' }]}
                  rows={daily.map((d) => [fmtDay(d.date) + (d.partial ? ' (so far)' : ''), fmtInt(d.riders), fmtInt(d.helmeted), `${d.pct.toFixed(1)}%`])}
                />
              }
            />
            <ChartCard
              title="Events by type"
              description={`${fmtInt(totalEvents)} events in ${days} days.`}
              badge={badge}
              chart={
                <ul className="space-y-2">
                  {a.by_type
                    .filter((t) => t.count > 0)
                    .map((t) => {
                      const max = a.by_type[0]?.count || 1
                      return (
                        <li key={t.type} className="grid grid-cols-[150px_minmax(0,1fr)_56px] items-center gap-3 text-[13.5px]">
                          <span className="truncate text-fg-2">{EVENT_LABEL[t.type]}</span>
                          <span aria-hidden className="h-3.5 overflow-hidden rounded-r-[4px]">
                            <span className="block h-full rounded-r-[4px] bg-info-mark" style={{ width: `${Math.max(1.5, (100 * t.count) / max)}%` }} />
                          </span>
                          <span className="tabular text-right text-fg">{fmtInt(t.count)}</span>
                        </li>
                      )
                    })}
                </ul>
              }
              table={
                <DataTable
                  caption="Events by type"
                  columns={[{ label: 'Type' }, { label: 'Events', align: 'right' }, { label: 'Share', align: 'right' }]}
                  rows={a.by_type.map((t) => [EVENT_LABEL[t.type], fmtInt(t.count), `${((100 * t.count) / Math.max(1, totalEvents)).toFixed(1)}%`])}
                />
              }
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <ChartCard
              title="Speed distribution"
              description="Vehicles by measured speed, from the calibrated ground plane."
              badge={badge}
              legend={
                <div className="flex gap-4">
                  <LegendItem colour={CHART.info} label="At or under the limit" />
                  <LegendItem colour={CHART.serious} label="Over the limit" />
                </div>
              }
              chart={
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={speed} margin={{ top: 22, right: 8, bottom: 4, left: -2 }} barCategoryGap={2}>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis
                        type="number"
                        dataKey="x"
                        domain={[0, 75]}
                        ticks={[0, 10, 20, 30, 40, 50, 60, 70]}
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={{ stroke: CHART.axis }}
                        tickFormatter={(v: number) => `${v}`}
                        label={{ value: 'km/h', position: 'insideBottomRight', offset: -2, fill: CHART.text, fontSize: 12 }}
                      />
                      <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={52} tickFormatter={(v: number) => fmtInt(v)} />
                      <Tooltip
                        cursor={{ fill: 'rgb(255 255 255 / 0.04)' }}
                        content={({ active, payload }) => {
                          const b = active ? (payload?.[0]?.payload as (typeof speed)[number] | undefined) : undefined
                          return b ? (
                            <TooltipBox
                              title={`${b.from_kmh} to ${b.to_kmh} km/h`}
                              rows={[{ label: 'Vehicles', value: fmtInt(b.count), swatch: b.from_kmh >= a.speed_limit_kmh ? CHART.serious : CHART.info }]}
                            />
                          ) : null
                        }}
                      />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                        {speed.map((b) => (
                          <Cell key={b.x} fill={b.from_kmh >= a.speed_limit_kmh ? CHART.serious : CHART.info} />
                        ))}
                      </Bar>
                      <ReferenceLine
                        x={a.speed_limit_kmh}
                        stroke={CHART.textStrong}
                        strokeDasharray="4 3"
                        label={{ value: `Limit ${a.speed_limit_kmh}`, position: 'top', fill: CHART.textStrong, fontSize: 12 }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              }
              table={
                <DataTable
                  caption="Vehicles by speed"
                  columns={[{ label: 'Speed' }, { label: 'Vehicles', align: 'right' }]}
                  rows={a.speed_histogram.map((b) => [`${b.from_kmh} to ${b.to_kmh} km/h`, fmtInt(b.count)])}
                />
              }
            />
            <ChartCard
              title="Peak hours"
              description="Events by hour of day, all days together."
              badge={badge}
              chart={
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={a.peak_hours} margin={{ top: 22, right: 8, bottom: 4, left: -2 }} barCategoryGap={3}>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis
                        dataKey="hour"
                        tick={AXIS_TICK}
                        tickLine={false}
                        axisLine={{ stroke: CHART.axis }}
                        interval={2}
                        tickFormatter={(h: number) => String(h).padStart(2, '0')}
                      />
                      <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={52} tickFormatter={(v: number) => fmtInt(v)} />
                      <Tooltip
                        cursor={{ fill: 'rgb(255 255 255 / 0.04)' }}
                        content={({ active, payload }) => {
                          const h = active ? (payload?.[0]?.payload as AnalyticsSummary['peak_hours'][number] | undefined) : undefined
                          return h ? (
                            <TooltipBox
                              title={`${String(h.hour).padStart(2, '0')}:00 to ${String(h.hour + 1).padStart(2, '0')}:00`}
                              rows={[{ label: 'Events', value: fmtInt(h.events), swatch: CHART.info }]}
                            />
                          ) : null
                        }}
                      />
                      <Bar
                        dataKey="events"
                        fill={CHART.info}
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={false}
                        label={(p: { x?: number | string; y?: number | string; width?: number | string; index?: number }) =>
                          peak && p.index === peak.hour ? (
                            <text
                              x={Number(p.x) + Number(p.width) / 2}
                              y={Number(p.y) - 6}
                              textAnchor="middle"
                              fill={CHART.textStrong}
                              fontSize={12}
                              fontWeight={600}
                            >
                              {fmtInt(peak.events)}
                            </text>
                          ) : (
                            <g />
                          )
                        }
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              }
              table={
                <DataTable
                  caption="Events by hour"
                  columns={[{ label: 'Hour' }, { label: 'Events', align: 'right' }]}
                  rows={a.peak_hours.map((h) => [`${String(h.hour).padStart(2, '0')}:00`, fmtInt(h.events)])}
                />
              }
            />
          </div>

          <ChartCard
            title="Hotspots"
            description="Events per camera. Circle area follows the count."
            badge={badge}
            chart={
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                {cameras ? <HotspotMap hotspots={a.hotspots} cameras={cameras} /> : null}
                <ol className="space-y-2.5 self-center">
                  {a.hotspots.map((h, i) => {
                    const max = a.hotspots[0]?.events || 1
                    return (
                      <li key={h.camera_id} className="grid grid-cols-[22px_150px_minmax(0,1fr)_64px] items-center gap-3 text-[14px]">
                        <span className="numeral text-[17px] text-fg-3">{i + 1}</span>
                        <span className="truncate text-fg">{cameraName(h.camera_id, cameras)}</span>
                        <span aria-hidden className="h-3.5 overflow-hidden rounded-r-[4px]">
                          <span className="block h-full rounded-r-[4px] bg-violation-mark" style={{ width: `${(100 * h.events) / max}%` }} />
                        </span>
                        <span className="tabular text-right text-fg">{fmtInt(h.events)}</span>
                      </li>
                    )
                  })}
                </ol>
              </div>
            }
            table={
              <DataTable
                caption="Events per camera"
                columns={[{ label: 'Camera' }, { label: 'Events', align: 'right' }]}
                rows={a.hotspots.map((h) => [cameraName(h.camera_id, cameras), fmtInt(h.events)])}
              />
            }
          />
        </>
      ) : res.loading ? (
        <p className="panel p-6 text-[14px] text-fg-2">Loading analytics…</p>
      ) : null}
    </div>
  )
}
