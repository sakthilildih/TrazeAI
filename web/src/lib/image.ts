import { useEffect, useState } from 'react'

/** Loads a picture for drawing on a canvas. Null until it is ready. */
export function useImage(src: string | null): HTMLImageElement | null {
  const [image, setImage] = useState<{ src: string; img: HTMLImageElement } | null>(null)
  useEffect(() => {
    if (!src) return
    let alive = true
    const img = new Image()
    img.src = src
    img.decode().then(
      () => alive && setImage({ src, img }),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [src])
  // never the previous picture while a new one loads
  return image?.src === src ? image.img : null
}
