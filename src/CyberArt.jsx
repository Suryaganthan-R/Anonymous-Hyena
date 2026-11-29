/* Decorative vector art and icons. All purely presentational. */

const Icon = ({ children, className = '', ...props }) => (
  <svg className={`icon ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
    {children}
  </svg>
)

const HyenaMark = () => (
  <Icon className="hyena-mark" viewBox="0 0 48 48" strokeWidth="1.7">
    <path d="M7 4l11 10 6-3 6 3L41 4l1 17-4 7 1 7-8 3-7 8-7-8-8-3 1-7-4-7z" />
    <path d="M10 10l2 10M38 10l-2 10M13 23l8 4M35 23l-8 4M21 27l3 7 3-7M19 36l5-2 5 2M24 15v6" />
  </Icon>
)

/* Holds both themes' logos; each stylesheet hides the one it does not use. */
export const BrandMark = () => (
  <div className="brand-mark" aria-hidden="true"><HyenaMark /><span className="mark-core" /></div>
)

export const GoogleIcon = () => (
  <Icon className="google-icon" viewBox="0 0 48 48" stroke="none">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </Icon>
)

export const BellIcon = () => (
  <Icon><path d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21a2.2 2.2 0 004 0" /></Icon>
)

export const CodeIcon = () => (
  <Icon><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 5l-4 14" /></Icon>
)

export const RocketIcon = () => (
  <Icon>
    <path d="M14 4c3-2 6-1 6-1s1 3-1 6l-6 7-5-5zM8 11H4l3-4h4M13 16v4l4-3v-4M7 15c-3 1-3 6-3 6s5 0 6-3" />
    <circle cx="15.5" cy="8.5" r="1.4" />
  </Icon>
)

export const WifiIcon = () => (
  <Icon strokeWidth="2.2"><path d="M2.5 9a14 14 0 0119 0M6 12.8a9 9 0 0112 0M9.5 16.4a4 4 0 015 0M12 20h.01" /></Icon>
)

export const LayersIcon = () => (
  <Icon><path d="M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5" /></Icon>
)

/* Rough continent outlines on a 100 x 50 grid, sampled into dots. */
const continents = [
  '3,9 8,5 17,4 24,6 31,5 33,9 29,12 31,15 26,19 24,23 21,22 23,26 19,24 15,20 13,15 9,12 5,13',
  '35,2 43,1 42,6 38,9 35,6',
  '25,26 30,25 36,29 38,32 35,36 33,40 29,46 27,42 27,36 24,31',
  '46,9 49,6 54,4 58,6 57,11 52,13 49,15 45,15 46,12',
  '46,18 52,16 58,17 62,21 65,23 61,28 60,33 56,39 53,36 52,29 46,26 44,22',
  '57,5 66,3 78,2 90,5 97,8 92,11 89,15 85,17 86,21 81,24 79,29 76,25 73,23 70,30 67,23 62,20 58,17 60,12 56,10',
  '80,31 84,30 89,32 87,34 82,33',
  '82,38 87,35 92,36 94,41 91,45 87,42 83,43',
].map((shape) => shape.split(' ').map((point) => point.split(',').map(Number)))

const insidePolygon = (x, y, polygon) => polygon.reduce((inside, [x1, y1], index) => {
  const [x2, y2] = polygon[(index + polygon.length - 1) % polygon.length]
  const crosses = (y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1
  return crosses ? !inside : inside
}, false)

const mapDots = []
for (let y = 0.5; y < 50; y += 1) {
  for (let x = 0.5; x < 100; x += 1) {
    if (continents.some((shape) => insidePolygon(x, y, shape))) mapDots.push(`M${x} ${y}h.01`)
  }
}
const mapPath = mapDots.join('')

const mapTargets = [[19, 14], [31, 34], [54, 11], [77, 16], [88, 40]]

export const WorldMap = () => (
  <svg className="world-map" viewBox="0 0 100 50" aria-hidden="true" focusable="false">
    <path d={mapPath} className="world-dots" />
    {mapTargets.map(([x, y], index) => (
      <g key={`${x}-${y}`} className="world-target" style={{ animationDelay: `${index * 0.7}s` }}>
        <path d={`M${x - 2} ${y - 0.8}v-1.2h1.2M${x + 0.8} ${y - 2}h1.2v1.2M${x + 2} ${y + 0.8}v1.2h-1.2M${x - 0.8} ${y + 2}h-1.2v-1.2`} />
        <rect x={x - 0.5} y={y - 0.5} width="1" height="1" />
      </g>
    ))}
  </svg>
)

export const EmblemHud = () => (
  <svg className="emblem-hud" viewBox="0 0 400 400" aria-hidden="true" focusable="false">
    <circle className="hud-line" cx="200" cy="200" r="164" />
    <circle className="hud-line hud-faint" cx="200" cy="200" r="132" />
    <g className="hud-spin hud-slow">
      <circle className="hud-arc hud-violet" cx="200" cy="200" r="174" pathLength="100" strokeDasharray="13 37 5 45" />
    </g>
    <g className="hud-spin hud-reverse">
      <circle className="hud-ticks" cx="200" cy="200" r="150" pathLength="360" strokeDasharray="1 5" />
      <circle className="hud-arc hud-magenta" cx="200" cy="200" r="164" pathLength="100" strokeDasharray="9 24 2 65" />
    </g>
    <g className="hud-spin hud-fast">
      <circle className="hud-arc hud-cyan" cx="200" cy="200" r="184" pathLength="100" strokeDasharray="4 46 1 49" />
    </g>
    <path className="hud-bracket" d="M24 76V42h40M336 42h40v34M376 324v34h-40M64 358H24v-34" />
    <path className="hud-cross" d="M2 200h24M14 188v24M374 200h24M386 188v24" />
  </svg>
)

/* Ornaments that sit in the page margins on wide screens. */
export const SideDecor = () => (
  <div className="side-decor" aria-hidden="true">
    <pre className="decor-binary">{'01001011\n01000101\n01001001\n01001001'}</pre>
    <span className="decor-stripes decor-stripes-left" />
    <span className="decor-stripes decor-stripes-low" />
    <span className="decor-stripes decor-stripes-right" />
    <svg className="decor-hacker" viewBox="0 0 120 220">
      <path d="M60 6C36 8 28 32 29 54c1 14 5 22 9 28L10 98 2 126M60 6c24 2 32 26 31 48-1 14-5 22-9 28l28 16 8 28" />
      <path d="M60 22c-14 1-21 16-20 33 1 18 11 32 20 36 9-4 19-18 20-36 1-17-6-32-20-33zM38 82l22 26 22-26" />
      <path d="M8 140h104v70H8zM8 152h104M16 146h2M22 146h2M28 146h2M20 168l8 6-8 6M34 182h18M20 196h56" />
    </svg>
  </div>
)
