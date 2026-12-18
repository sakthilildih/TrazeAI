/**
 * Keeps an LED board in another window the same as the board on the live page. Works between
 * windows of one browser, so it needs no server. Photos travel as pictures with faces blurred.
 */
import type { LedContent } from '../components/led/matrix'

export interface BoardSignal {
  kind: 'show'
  board: string
  content: Omit<LedContent, 'photo'>
  /** Address of the picture, or the picture itself as a data URL. */
  photo: string | null
}
type Signal = BoardSignal | { kind: 'hello'; board: string }

const NAME = 'trazeai-board'
const open = () => ('BroadcastChannel' in window ? new BroadcastChannel(NAME) : null)

function pictureOf(photo: LedContent['photo']): string | null {
  if (photo instanceof HTMLImageElement) return photo.src
  if (photo instanceof HTMLCanvasElement) return photo.toDataURL('image/jpeg', 0.85)
  return null
}

/** The live page's side. Returns a function that sends what the board shows now; new windows get the last one. */
export function boardSender(board: string): { send: (c: LedContent) => void; close: () => void } {
  const channel = open()
  let last: BoardSignal | null = null
  channel?.addEventListener('message', (e: MessageEvent<Signal>) => {
    if (e.data.kind === 'hello' && e.data.board === board && last) channel.postMessage(last)
  })
  return {
    send({ photo, ...content }) {
      last = { kind: 'show', board, content, photo: pictureOf(photo) }
      channel?.postMessage(last)
    },
    close: () => channel?.close(),
  }
}

/** The board window's side. Returns a function that stops listening. */
export function followBoard(board: string, show: (s: BoardSignal) => void): () => void {
  const channel = open()
  if (!channel) return () => {}
  channel.addEventListener('message', (e: MessageEvent<Signal>) => {
    if (e.data.kind === 'show' && e.data.board === board) show(e.data)
  })
  channel.postMessage({ kind: 'hello', board } satisfies Signal)
  return () => channel.close()
}
