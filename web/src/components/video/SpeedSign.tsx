import { cx } from '../../lib/cx'

/** The round speed limit sign in the corner of a camera picture. */
export function SpeedSign({ kmh, compact, title }: { kmh: number; compact?: boolean; title?: string }) {
  return (
    <span
      title={title ?? `Speed limit for this camera: ${kmh} km/h`}
      className={cx(
        'numeral flex aspect-square shrink-0 items-center justify-center rounded-full bg-white text-[#111] shadow-[0_2px_8px_rgb(0_0_0/0.5)]',
        compact ? 'size-9 border-[4px] text-[15px]' : 'size-12 border-[5px] text-[21px] max-sm:size-9 max-sm:border-[4px] max-sm:text-[15px]',
      )}
      style={{ borderColor: '#d8262c' }}
    >
      <span className="sr-only">Speed limit </span>
      {kmh}
    </span>
  )
}
