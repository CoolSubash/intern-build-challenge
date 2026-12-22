/**
 * A drawn illustration for each listing. The data is synthetic and has no photos, so instead of
 * stock photos of real houses we draw one: the shape follows the property type and the colors are
 * picked from the listing id, so every card looks different but the same listing always looks the same.
 */

const PALETTES = [
  { sky: ["#dbeafe", "#eff6ff"], wall: "#f8fafc", roof: "#1e3a8a", trim: "#93c5fd" },
  { sky: ["#fef3c7", "#fffbeb"], wall: "#fff7ed", roof: "#9a3412", trim: "#fdba74" },
  { sky: ["#dcfce7", "#f0fdf4"], wall: "#f8fafc", roof: "#166534", trim: "#86efac" },
  { sky: ["#ede9fe", "#f5f3ff"], wall: "#fafaf9", roof: "#5b21b6", trim: "#c4b5fd" },
  { sky: ["#e0f2fe", "#f0f9ff"], wall: "#fefce8", roof: "#0f766e", trim: "#5eead4" },
  { sky: ["#fce7f3", "#fdf2f8"], wall: "#f8fafc", roof: "#9d174d", trim: "#f9a8d4" },
];

function hash(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

function Door({ x, color }: { x: number; color: string }) {
  return <rect x={x} y={112} width={16} height={28} rx={2} fill={color} />;
}

function Window({ x, y, trim }: { x: number; y: number; trim: string }) {
  return (
    <g>
      <rect x={x} y={y} width={18} height={16} rx={2} fill="#e0f2fe" stroke={trim} strokeWidth={2} />
      <line x1={x + 9} y1={y} x2={x + 9} y2={y + 16} stroke={trim} strokeWidth={1.5} />
    </g>
  );
}

function SingleFamily({ p }: { p: (typeof PALETTES)[number] }) {
  return (
    <g>
      <rect x={70} y={82} width={100} height={58} fill={p.wall} stroke="#cbd5e1" />
      <polygon points="60,86 120,46 180,86" fill={p.roof} />
      <rect x={146} y={52} width={12} height={22} fill={p.roof} opacity={0.8} />
      <Door x={112} color={p.roof} />
      <Window x={80} y={96} trim={p.trim} />
      <Window x={142} y={96} trim={p.trim} />
    </g>
  );
}

function Duplex({ p }: { p: (typeof PALETTES)[number] }) {
  return (
    <g>
      <rect x={50} y={80} width={140} height={60} fill={p.wall} stroke="#cbd5e1" />
      <polygon points="42,84 120,50 198,84" fill={p.roof} />
      <line x1={120} y1={80} x2={120} y2={140} stroke="#cbd5e1" strokeWidth={2} />
      <Door x={92} color={p.roof} />
      <Door x={132} color={p.roof} />
      <Window x={60} y={94} trim={p.trim} />
      <Window x={162} y={94} trim={p.trim} />
    </g>
  );
}

function Townhouse({ p }: { p: (typeof PALETTES)[number] }) {
  return (
    <g>
      {[0, 1, 2].map((i) => (
        <g key={i} opacity={i === 1 ? 1 : 0.85}>
          <rect x={48 + i * 48} y={66 + (i === 1 ? -8 : 0)} width={46} height={74 + (i === 1 ? 8 : 0)} fill={p.wall} stroke="#cbd5e1" />
          <rect x={46 + i * 48} y={60 + (i === 1 ? -8 : 0)} width={50} height={8} fill={p.roof} />
          <Window x={62 + i * 48} y={76 + (i === 1 ? -6 : 0)} trim={p.trim} />
          <Door x={63 + i * 48} color={p.roof} />
        </g>
      ))}
    </g>
  );
}

export function HouseArt({
  id,
  type,
  className = "",
  label,
  wide = false,
}: {
  id: string;
  type: string | null;
  className?: string;
  label?: string;
  /** Banner shape: widen the scene instead of zooming in on the house. */
  wide?: boolean;
}) {
  const p = PALETTES[hash(id) % PALETTES.length];
  const gradientId = `sky-${id}`;
  const kind = (type ?? "").toLowerCase();
  return (
    <svg
      viewBox={wide ? "-240 0 720 160" : "0 0 240 160"}
      preserveAspectRatio={wide ? "xMidYMax slice" : "xMidYMid slice"}
      role="img"
      aria-label={label ?? `Illustration of a ${type ?? "house"}`}
      className={className}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sky[0]} />
          <stop offset="1" stopColor={p.sky[1]} />
        </linearGradient>
      </defs>
      <rect x={-240} width="720" height="160" fill={`url(#${gradientId})`} />
      <circle cx={200} cy={34} r={14} fill="#fde68a" opacity={0.9} />
      <ellipse cx={30} cy={142} rx={26} ry={18} fill="#86efac" opacity={0.7} />
      <ellipse cx={214} cy={144} rx={22} ry={14} fill="#86efac" opacity={0.7} />
      {wide && (
        <g fill="#86efac" opacity={0.8}>
          <rect x={-58} y={110} width={6} height={30} fill="#a16207" />
          <circle cx={-55} cy={100} r={22} />
          <rect x={300} y={104} width={6} height={36} fill="#a16207" />
          <circle cx={303} cy={92} r={26} />
          <ellipse cx={-160} cy={144} rx={40} ry={16} />
          <ellipse cx={400} cy={144} rx={36} ry={14} />
        </g>
      )}
      {kind.includes("duplex") ? <Duplex p={p} /> : kind.includes("town") ? <Townhouse p={p} /> : <SingleFamily p={p} />}
      <rect x={-240} y={140} width="720" height="20" fill="#bbf7d0" />
      <rect x={112} y={140} width={16} height={20} fill="#e2e8f0" />
    </svg>
  );
}
