// Stylised front/back body map. Each muscle is one shape on the left half and is mirrored
// across x = 100, so both sides light up together. Original artwork, drawn for this app.

type Shape = { m: string; d: string }

const FRONT: Shape[] = [
  { m: 'traps', d: 'M93,56 C88,62 82,66 74,69 C82,71 90,70 96,67 Z' },
  { m: 'side_delts', d: 'M70,70 C59,71 52,79 51,93 C54,97 58,96 60,92 C60,82 64,76 70,73 Z' },
  { m: 'front_delts', d: 'M73,70 C65,74 61,82 61,93 C67,97 74,93 78,85 C80,78 79,72 73,70 Z' },
  { m: 'chest', d: 'M98,73 L98,109 C88,115 76,112 70,104 C66,97 71,86 80,79 C87,74 93,73 98,73 Z' },
  { m: 'biceps', d: 'M59,98 C53,106 51,118 53,131 C58,135 64,133 66,127 C68,116 67,106 63,98 Z' },
  { m: 'forearms', d: 'M53,137 C48,150 45,164 45,180 C49,184 54,184 56,180 C60,165 64,150 65,138 Z' },
  { m: 'abs', d: 'M88,116 L97,116 L97,133 L88,134 Z M88,137 L97,137 L97,154 L88,155 Z M88,158 L97,158 L97,178 C93,180 90,179 88,176 Z' },
  { m: 'obliques', d: 'M85,114 C78,118 73,125 73,135 C73,151 77,166 84,178 L85,178 Z' },
  { m: 'quads', d: 'M83,192 C74,203 70,222 72,250 C74,265 80,273 88,273 C92,262 92,247 90,233 C88,219 90,205 93,196 Z' },
  { m: 'adductors', d: 'M96,197 C93,210 91,226 93,240 L98,236 L98,197 Z' },
  { m: 'calves', d: 'M77,292 C73,309 73,329 77,348 C80,352 84,351 86,345 C88,326 88,308 86,294 Z' },
]

const BACK: Shape[] = [
  { m: 'traps', d: 'M98,52 L98,104 C92,98 86,86 75,70 C84,65 92,59 98,52 Z' },
  { m: 'side_delts', d: 'M70,70 C59,71 52,79 51,93 C54,97 58,96 60,92 C60,82 64,76 70,73 Z' },
  { m: 'rear_delts', d: 'M73,70 C65,73 61,81 61,92 C67,96 74,92 77,84 C79,78 78,73 73,70 Z' },
  { m: 'upper_back', d: 'M86,86 C82,92 79,98 79,106 C85,111 91,112 96,110 L96,104 C92,99 89,93 86,86 Z' },
  { m: 'triceps', d: 'M59,98 C53,106 51,118 53,131 C58,135 64,133 66,127 C68,116 67,106 63,98 Z' },
  { m: 'forearms', d: 'M53,137 C48,150 45,164 45,180 C49,184 54,184 56,180 C60,165 64,150 65,138 Z' },
  { m: 'lats', d: 'M77,101 C72,112 71,128 74,146 C80,156 88,160 96,160 L96,152 C90,142 86,128 84,114 C82,110 80,106 77,101 Z' },
  { m: 'lower_back', d: 'M90,152 L97,155 L97,184 L87,184 C87,172 88,161 90,152 Z' },
  { m: 'glutes', d: 'M98,188 C86,186 76,192 75,205 C75,219 85,227 98,225 Z' },
  { m: 'hamstrings', d: 'M77,229 C73,242 73,257 77,270 C82,274 90,274 94,268 C96,253 96,239 94,229 Z' },
  { m: 'calves', d: 'M77,290 C71,304 72,322 78,338 C82,341 88,339 90,332 C92,316 90,302 87,290 Z' },
]

// Neutral (non-muscle) parts drawn once on each side, for the silhouette.
const NEUTRAL_HALF = [
  'M47,186 C43,192 43,200 47,204 C52,206 55,200 55,192 Z', // hand
  'M84,276 C80,280 80,288 84,290 C88,290 90,284 89,278 Z', // knee
  'M79,352 C75,356 74,362 79,364 L88,364 C89,359 88,354 86,352 Z', // foot
  'M74,180 C80,186 90,190 98,190 L98,184 C90,184 82,182 74,180 Z', // hip line
]

function Figure({ shapes, x, label, heat, color, selected, onPick }: {
  shapes: Shape[]; x: number; label: string; heat: Record<string, number>; color: string; selected: string | null; onPick: (m: string) => void
}) {
  const half = (flip: boolean) => (
    <g transform={flip ? 'translate(200,0) scale(-1,1)' : undefined}>
      {NEUTRAL_HALF.map((d, i) => <path key={i} d={d} fill="#1a1d25" />)}
      {shapes.map((s) => {
        const h = heat[s.m] ?? 0
        const isSel = selected === s.m
        return (
          <path
            key={s.m} d={s.d} className="muscle"
            fill={h > 0 ? color : '#1f232d'}
            fillOpacity={h > 0 ? 0.22 + 0.78 * h : 1}
            stroke={isSel ? '#ffffff' : '#08090c'} strokeWidth={isSel ? 1.6 : 1}
            filter={h > 0.6 ? 'url(#glow)' : undefined}
            onClick={() => onPick(s.m)}
          />
        )
      })}
    </g>
  )
  return (
    <g transform={`translate(${x},0)`}>
      <ellipse cx="100" cy="30" rx="15" ry="19" fill="#1a1d25" />
      <rect x="92" y="47" width="16" height="12" rx="5" fill="#1a1d25" />
      {half(false)}
      {half(true)}
      <text x="100" y="384" textAnchor="middle" fontSize="10" letterSpacing="2.5" fill="#5d6475" fontWeight="700">{label}</text>
    </g>
  )
}

export default function Anatomy({ heat, color, selected, onPick }: {
  heat: Record<string, number>; color: string; selected: string | null; onPick: (m: string) => void
}) {
  return (
    <svg viewBox="34 6 332 386" className="w-full" style={{ maxHeight: 460 }}>
      <defs>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.4" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <Figure shapes={FRONT} x={0} label="FRONT" heat={heat} color={color} selected={selected} onPick={onPick} />
      <Figure shapes={BACK} x={200} label="BACK" heat={heat} color={color} selected={selected} onPick={onPick} />
    </svg>
  )
}
