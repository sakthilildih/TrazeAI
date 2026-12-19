/**
 * The crash model at work, live in this browser: pictures of an accident go in, five for each second. Each vehicle is cut
 * out and scored. When the score at one place jumps, the alert goes to the dashboard.
 */
import { useEffect, useRef, useState } from 'react'
import { Ambulance, BellRing, Camera, ChevronRight, ImageUp, Loader, Play, ScanSearch, type LucideIcon } from 'lucide-react'
import type { EvidenceMoment } from '../../api/types'
import { cx } from '../../lib/cx'
import { lookForCrash, openPhoto } from '../../vision/client'
import { CRASH, crashAlarm } from '../../vision/crash'
import type { Box, CrashLook, Progress } from '../../vision/types'
import { Button } from '../ui/primitives'

const BASE = import.meta.env.BASE_URL
const JILIN = 'Video: Wikimedia Commons, public domain'
const KAGGLE = 'Kaggle, Accident Detection From CCTV Footage, Charan Kumar'

interface Scene {
  id: string
  name: string
  folder: string
  cover: number
  credit: string
}

const SCENES: Scene[] = [
  { id: 'jilin', name: 'Van hits a parked car', folder: 'crash/jilin', cover: 18, credit: JILIN },
  { id: 'test23', name: 'Car and van, far away', folder: 'footage/crash/test23', cover: 24, credit: KAGGLE },
  { id: 'test25', name: 'Car hits from behind', folder: 'footage/crash/test25', cover: 19, credit: KAGGLE },
  { id: 'normal', name: 'Calm road, no crash', folder: 'crash/normal', cover: 12, credit: 'HELMET dataset, CC BY 4.0' },
]
const pictureUrl = (s: Scene, n: number) => `${BASE}${s.folder}/${String(n).padStart(2, '0')}.jpg`

export interface CrashFound {
  moments: EvidenceMoment[]
  score: number
  before: number
  credit: string
}

interface Run {
  scene: Scene | null
  url: string
  total: number
  size: [number, number]
  seen: CrashLook[][]
  alarmAt: number | null
  progress: Progress | null
  done: boolean
  error?: string
}

const WAY: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Camera, title: 'Accident on camera', text: '5 pictures a second' },
  { icon: ScanSearch, title: 'Our model finds it', text: 'YOLO11s, every vehicle' },
  { icon: BellRing, title: 'Alert on the dashboard', text: 'Picture, place and time' },
  { icon: Ambulance, title: 'Call to the ambulance', text: 'By itself, with the location' },
]

const part = (b: Box, [w, h]: [number, number]): [number, number, number, number] => [b[0] / w, b[1] / h, b[2] / w, b[3] / h]

/** The score of every picture. The dark line is the limit. */
function Scores({ run }: { run: Run }) {
  return (
    <div>
      <div className="relative flex h-[92px] items-end gap-[3px]" role="img" aria-label="Crash score of each picture">
        <span aria-hidden className="absolute inset-x-0 border-t-2 border-dashed border-asphalt" style={{ bottom: `${CRASH.sure * 100}%` }} />
        {Array.from({ length: run.total }, (_, i) => {
          const s = run.seen[i]?.[0]?.sure ?? 0
          return <span key={i} className={cx('flex-1 rounded-t-[3px]', run.alarmAt !== null && i >= run.alarmAt ? 'bg-violation-mark' : s >= CRASH.sure ? 'bg-asphalt' : 'bg-fg-3/45')} style={{ height: `${Math.max(2, s * 100)}%` }} />
        })}
      </div>
      <p className="mt-1.5 text-[13.5px] text-fg-2">Highest crash score in each picture. Dashed line: {CRASH.sure * 100}%. Red: alarm.</p>
    </div>
  )
}

export function CrashModel({ onFound, alerted }: { onFound: (f: CrashFound) => void; alerted: boolean }) {
  const [scenes, setScenes] = useState<Scene[]>(SCENES.filter((s) => !s.folder.startsWith('footage')))
  const [run, setRun] = useState<Run | null>(null)
  const turn = useRef(0)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const t = turn
    // The Kaggle pictures belong to their authors and are only on the computer of the team.
    void Promise.all(SCENES.map((s) => fetch(pictureUrl(s, 1), { method: 'HEAD' }).then((r) => r.ok && !!r.headers.get('content-type')?.startsWith('image/'), () => false))).then((there) =>
      setScenes(SCENES.filter((_, i) => there[i])),
    )
    return () => {
      t.current++
    }
  }, [])

  const play = async (scene: Scene) => {
    const mine = ++turn.current
    const total = ((await fetch(`${BASE}${scene.folder}/list.json`).then((r) => r.json())) as { pictures: number }).pictures
    let now: Run = { scene, url: pictureUrl(scene, 1), total, size: [1280, 720], seen: [], alarmAt: null, progress: null, done: false }
    const set = (p: Partial<Run>) => {
      now = { ...now, ...p }
      if (mine === turn.current) setRun(now)
    }
    set({})
    try {
      let found: CrashFound | null = null
      for (let n = 1; n <= total; n++) {
        const bitmap = await createImageBitmap(await fetch(pictureUrl(scene, n)).then((r) => r.blob()))
        const size: [number, number] = [bitmap.width, bitmap.height]
        const looks = await lookForCrash(bitmap, (progress) => set({ progress }))
        if (mine !== turn.current) return
        const seen = [...now.seen, looks]
        const alarm = now.alarmAt === null ? crashAlarm(seen) : null
        set({ url: pictureUrl(scene, n), size, seen, progress: null, alarmAt: alarm ? n - 1 : now.alarmAt })
        if (alarm)
          found = {
            score: alarm.now,
            before: alarm.before,
            credit: scene.credit,
            moments: [
              { url: pictureUrl(scene, Math.max(1, n - 9)), label: 'Before' },
              { url: pictureUrl(scene, n), label: 'The alarm', box: part(alarm.box, size), mark: `Crash ${Math.round(alarm.now * 100)}%` },
              { url: pictureUrl(scene, total), label: 'After' },
            ],
          }
      }
      set({ done: true })
      if (found) onFound(found)
    } catch (e) {
      set({ done: true, error: e instanceof Error ? e.message : 'The model could not run in this browser.' })
    }
  }

  const own = async (file: File) => {
    const mine = ++turn.current
    const url = URL.createObjectURL(file)
    let now: Run = { scene: null, url, total: 1, size: [1, 1], seen: [], alarmAt: null, progress: null, done: false }
    const set = (p: Partial<Run>) => {
      now = { ...now, ...p }
      if (mine === turn.current) setRun(now)
    }
    set({})
    try {
      const bitmap = await openPhoto(file)
      const size: [number, number] = [bitmap.width, bitmap.height]
      const looks = await lookForCrash(bitmap, (progress) => set({ progress }))
      if (mine !== turn.current) return
      const top = looks[0]
      const crash = !!top && top.sure >= CRASH.photo
      set({ size, seen: [looks], progress: null, done: true, alarmAt: crash ? 0 : null })
      if (crash) onFound({ score: top.sure, before: 0, credit: 'Your own picture', moments: [{ url, label: 'Your picture', box: part(top.box, size), mark: `Crash ${Math.round(top.sure * 100)}%` }] })
    } catch {
      set({ done: true, error: 'This picture could not be checked. Use a JPG or PNG.' })
    }
  }

  const looks = run?.seen[run.seen.length - 1] ?? []
  const at = !run ? -1 : run.alarmAt === null ? 1 : alerted ? 3 : 2

  return (
    <section aria-labelledby="model-h" className="panel p-5 sm:p-6">
      <h2 id="model-h" className="font-display text-[24px] leading-tight font-[700]">
        From the accident to the ambulance
      </h2>
      <ol className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {WAY.map((w, i) => (
          <li key={w.title} className={cx('relative flex items-center gap-3 rounded-[10px] border-2 p-3 transition-colors max-sm:flex-col max-sm:items-start', i <= at ? 'border-asphalt bg-asphalt text-white' : 'border-line bg-ink-1')}>
            <w.icon aria-hidden className="size-7 shrink-0" strokeWidth={2} />
            <div className="min-w-0">
              <p className="text-[15.5px] leading-tight font-[720]">{w.title}</p>
              <p className={cx('text-[13.5px] leading-snug', i <= at ? 'text-white/85' : 'text-fg-2')}>{w.text}</p>
            </div>
            {i < 3 ? <ChevronRight aria-hidden className="absolute top-1/2 -right-[19px] z-10 hidden size-6 text-asphalt -translate-y-1/2 lg:block" strokeWidth={3} /> : null}
          </li>
        ))}
      </ol>

      <p className="mt-5 text-[16px] font-[660]">Pick a road. None of these videos was used to train the model.</p>
      <ul className="mt-2.5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {scenes.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              aria-pressed={run?.scene?.id === s.id}
              onClick={() => void play(s)}
              className={cx('block w-full overflow-hidden rounded-[10px] border-[3px] text-left', run?.scene?.id === s.id ? 'border-asphalt' : 'border-line hover:border-line-strong')}
            >
              <img src={pictureUrl(s, s.cover)} alt="" className="aspect-video w-full object-cover" />
              <span className="flex items-center gap-2 px-2.5 py-2 text-[14.5px] leading-tight font-[660]">
                <Play aria-hidden className="size-4 shrink-0 fill-current" /> {s.name}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <input ref={input} type="file" accept="image/*" className="sr-only" aria-label="Choose an accident picture" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void own(f) }} />
      <Button icon={ImageUp} className="mt-3" onClick={() => input.current?.click()}>
        Use your own accident picture
      </Button>

      {run ? (
        <div className="mt-5 grid items-start gap-5 border-t border-line pt-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          <div className="relative overflow-hidden rounded-[10px] bg-black">
            <img src={run.url} alt="The road picture being checked" className="block max-h-[70vh] w-full object-contain" />
            {run.seen.length ? (
              <svg viewBox={`0 0 ${run.size[0]} ${run.size[1]}`} aria-hidden className="absolute inset-0 size-full">
                {looks.map((l, i) => {
                  const hot = l.sure >= CRASH.sure
                  const k = run.size[0] / 1280
                  return (
                    <g key={i}>
                      <rect x={l.box[0]} y={l.box[1]} width={l.box[2] - l.box[0]} height={l.box[3] - l.box[1]} fill="none" stroke={hot ? '#e02430' : '#fff'} strokeWidth={(hot ? 5 : 2) * k} />
                      {hot ? (
                        <>
                          <rect x={l.box[0]} y={Math.max(0, l.box[1] - 34 * k)} width={64 * k} height={34 * k} fill="#e02430" />
                          <text x={l.box[0] + 7 * k} y={Math.max(0, l.box[1] - 34 * k) + 26 * k} fontSize={25 * k} fontWeight={700} fill="#fff">
                            {Math.round(l.sure * 100)}%
                          </text>
                        </>
                      ) : null}
                    </g>
                  )
                })}
              </svg>
            ) : null}
          </div>
          <div aria-live="polite" className="space-y-4">
            {run.error ? (
              <p role="alert" className="text-[16px] text-violation">{run.error}</p>
            ) : (
              <p className={cx('flex items-center gap-2.5 text-[21px] leading-tight font-[740]', run.alarmAt !== null ? 'text-violation' : run.done ? 'text-safe' : '')}>
                {!run.done && run.alarmAt === null ? <Loader aria-hidden className="size-6 shrink-0 animate-spin" /> : null}
                {run.alarmAt !== null
                  ? 'Crash found'
                  : run.done
                    ? 'No crash found'
                    : run.progress?.step === 'models'
                      ? `Loading the models, once only: ${Math.round((100 * run.progress.loaded) / run.progress.total)}%`
                      : `Looking at picture ${run.seen.length + 1} of ${run.total}`}
              </p>
            )}
            {run.total > 1 ? <Scores run={run} /> : null}
            <ul className="space-y-1 text-[15px] leading-snug">
              <li>{looks.length} vehicles cut out and checked in this picture.</li>
              <li>Alarm when the score at one place is over {CRASH.sure * 100}% for 3 pictures and rose by {CRASH.rise * 100} points or more.</li>
            </ul>
            {run.done && run.alarmAt !== null ? <p className="rounded-[8px] bg-ink-3/70 px-3.5 py-3 text-[15.5px] font-[640]">The alert is on the dashboard, and TRAZEAI is calling the nearest ambulance by itself. See below.</p> : null}
            {run.scene ? <p className="text-[13px] text-fg-2">{run.scene.credit}. Heads and plates blurred.</p> : null}
          </div>
        </div>
      ) : null}
    </section>
  )
}
