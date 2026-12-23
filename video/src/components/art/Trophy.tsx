import { color } from "../../theme";
import { times } from "../motion";

const GOLD = { light: "#FFC857", main: color.human, dark: "#C97F08", deep: "#9A6106" };

const star = times(10, (i) => {
  const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
  const radius = i % 2 ? 17 : 42;
  return `${(Math.cos(angle) * radius).toFixed(1)},${(Math.sin(angle) * radius - 62).toFixed(1)}`;
}).join(" ");

/** A cup about 350 wide and 390 tall, centred on the origin. */
export const Trophy: React.FC = () => (
  <g>
    <path d="M-104 -142H-158Q-176 -142 -174 -118Q-164 -30 -72 -14" fill="none" stroke={GOLD.dark} strokeWidth={24} strokeLinecap="round" />
    <path d="M104 -142H158Q176 -142 174 -118Q164 -30 72 -14" fill="none" stroke={GOLD.deep} strokeWidth={24} strokeLinecap="round" />
    <path d="M-24 34H24L34 128H-34Z" fill={GOLD.dark} />
    <path d="M4 34H24L34 128H8Z" fill={GOLD.deep} />
    <path d="M-114 -172H114V-98Q108 30 0 58Q-108 30 -114 -98Z" fill={GOLD.main} />
    <path d="M52 -172H114V-98Q108 30 0 58Q50 0 52 -98Z" fill={GOLD.dark} />
    <path d="M-92 -146V-96Q-90 -40 -62 -8" fill="none" stroke="#FFE3A8" strokeWidth={13} strokeLinecap="round" />
    <rect x={-130} y={-192} width={260} height={36} rx={13} fill={GOLD.light} />
    <polygon points={star} fill="#FFF7E8" />
    <rect x={-74} y={118} width={148} height={34} rx={8} fill={GOLD.main} />
    <rect x={-104} y={148} width={208} height={42} rx={10} fill={GOLD.dark} />
  </g>
);

/** Slow light rays to stand it in front of. */
export const Rays: React.FC<{ turn: number; reach: number }> = ({ turn, reach }) => (
  <g transform={`rotate(${turn})`}>
    <radialGradient id="ray-fade" gradientUnits="userSpaceOnUse" cx={0} cy={0} r={reach}>
      <stop offset="0.12" stopColor={GOLD.light} stopOpacity={0.4} />
      <stop offset="1" stopColor={color.human} stopOpacity={0} />
    </radialGradient>
    {times(12, (i) => {
      const [a, b] = [i * 30 - 7, i * 30 + 7].map((degrees) => (degrees * Math.PI) / 180) as [number, number];
      return <path key={i} d={`M0 0L${Math.cos(a) * reach} ${Math.sin(a) * reach}L${Math.cos(b) * reach} ${Math.sin(b) * reach}Z`} fill="url(#ray-fade)" />;
    })}
  </g>
);
