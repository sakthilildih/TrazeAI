/**
 * The LED board alone on a black screen, for a second window, a monitor or a projector. It follows
 * the live page that is open in the same browser. Without one it shows friendly messages.
 */
import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { Maximize } from 'lucide-react'
import { LedMatrix } from '../components/led/LedMatrix'
import { LED_COLS, LED_ROWS, type LedContent } from '../components/led/matrix'
import { followBoard, type BoardSignal } from '../lib/boardChannel'
import { positiveMessages } from '../lib/led'
import { useImage } from '../lib/image'

export default function BoardPage() {
  const { id = 'led-01' } = useParams()
  const [signal, setSignal] = useState<BoardSignal | null>(null)
  const [turn, setTurn] = useState(0)
  const [quiet, setQuiet] = useState(false)
  const photo = useImage(signal?.photo ?? null)

  useEffect(() => {
    document.title = `LED board ${id.replace(/\D+/, '')}: TRAZEAI`
    return followBoard(id, setSignal)
  }, [id])

  useEffect(() => {
    if (signal) return
    const t = window.setInterval(() => setTurn((n) => n + 1), 6000)
    return () => window.clearInterval(t)
  }, [signal])

  // the bar under the board goes away when the mouse rests
  useEffect(() => {
    let t = window.setTimeout(() => setQuiet(true), 5000)
    const wake = () => {
      setQuiet(false)
      window.clearTimeout(t)
      t = window.setTimeout(() => setQuiet(true), 3000)
    }
    for (const e of ['pointermove', 'pointerdown', 'keydown']) window.addEventListener(e, wake)
    return () => {
      window.clearTimeout(t)
      for (const e of ['pointermove', 'pointerdown', 'keydown']) window.removeEventListener(e, wake)
    }
  }, [])

  const content = useMemo<LedContent>(() => {
    if (signal) return { ...signal.content, photo }
    const all = positiveMessages(id, null, false)
    const m = all[turn % all.length]
    return { lines: m.lines, tone: m.tone, kind: m.kind }
  }, [signal, photo, turn, id])

  return (
    <main className="flex min-h-screen flex-col items-center justify-center overflow-hidden bg-black" style={{ cursor: quiet ? 'none' : undefined }}>
      <h1 className="sr-only">LED board {id}</h1>
      <div style={{ width: `min(100vw, ${((100 * LED_COLS) / LED_ROWS).toFixed(1)}vh)` }}>
        <LedMatrix content={content} />
      </div>
      <div
        className="fixed inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3 text-[13.5px] text-white/75 transition-opacity duration-500 focus-within:opacity-100"
        style={{ opacity: quiet ? 0 : 1 }}
      >
        <p>{signal ? 'Simulated LED board. It follows the live page.' : 'Simulated LED board. Open the live page in another window of this browser and it will follow.'}</p>
        <button
          type="button"
          onClick={() => void document.documentElement.requestFullscreen?.()}
          className="inline-flex items-center gap-2 rounded-md border border-white/35 px-3 py-1.5 font-semibold text-white hover:bg-white/12"
        >
          <Maximize aria-hidden className="size-4" />
          Full screen
        </button>
      </div>
    </main>
  )
}
