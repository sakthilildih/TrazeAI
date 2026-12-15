/**
 * Chart colours (validated with the dataviz palette checks on the dark panel surface #131a1f):
 * severity red/amber, under/over-limit blue/red and safe/red all pass lightness, chroma,
 * CVD separation and contrast. Text never uses a series colour.
 */
export const CHART = {
  grid: '#263139',
  axis: '#34424c',
  text: '#a6b3bc',
  textStrong: '#edf1f3',
  info: '#338ced',
  safe: '#1fb38b',
  serious: '#d94848',
  moderate: '#cf9019',
  neutral: '#5d6b75',
  surface: '#131a1f',
} as const

export const AXIS_TICK = { fill: CHART.text, fontSize: 12.5 } as const
