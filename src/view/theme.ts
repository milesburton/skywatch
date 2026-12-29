/** The look, taken from the reference picture: near-black sea, dark land, red defences, orange threats. */
export const THEME = {
  sea: '#0b0d10',
  grid: 'rgba(120, 130, 145, 0.07)',
  land: '#1f2328',
  coast: '#59616b',
  label: '#7d8590',
  labelDim: '#4f5660',
  white: '#e4e7eb',
  civil: '#c9ced5',
  friendly: '#7fb4dc',
  unknown: '#f0883e',
  red: '#e0524c',
  redFill: 'rgba(224, 82, 76, 0.06)',
  redSweep: 'rgba(224, 82, 76, 0.13)',
  adsb: '#8bc77a',
  adsbFill: 'rgba(139, 199, 122, 0.07)',
  adsbEdge: 'rgba(139, 199, 122, 0.35)',
  ais: '#6fc7c0',
  aisFill: 'rgba(111, 199, 192, 0.09)',
  aisEdge: 'rgba(111, 199, 192, 0.3)',
  trafficCovered: '#8793a3',
  trafficUncovered: '#c8b26a',
  font: '"JetBrains Mono", "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace',
} as const;

export const font = (px: number, weight = 400): string => `${weight} ${px}px ${THEME.font}`;
