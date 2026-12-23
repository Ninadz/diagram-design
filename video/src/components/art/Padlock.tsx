import { color } from "../../theme";
import { lerp } from "../motion";

/** `open` swings the shackle up and round. */
export const Padlock: React.FC<{
  x: number;
  y: number;
  scale?: number;
  open?: number;
  tint?: string;
  label?: string;
}> = ({ x, y, scale = 1, open = 0, tint = color.muted, label }) => (
  <g transform={`translate(${x},${y}) scale(${scale})`}>
    <g transform={`translate(44,${lerp(0, -34, open)}) scale(${lerp(1, -0.82, open)},1) translate(-44,0)`}>
      <path
        d="M-44 6V-52Q-44 -98 0 -98Q44 -98 44 -52V6"
        stroke={color.text}
        strokeWidth={20}
        fill="none"
        strokeLinecap="round"
      />
    </g>
    <rect x={-76} y={-8} width={152} height={124} rx={22} fill={tint} />
    <path d="M-76 14A22 22 0 0 1 -54 -8H54A22 22 0 0 1 76 14Z" fill="#FFFFFF" opacity={0.22} />
    <circle cx={0} cy={44} r={15} fill={color.bg} />
    <path d="M-7 48H7L11 82H-11Z" fill={color.bg} />
    {label ? (
      <text
        y={164}
        textAnchor="middle"
        fontFamily="Inter"
        fontWeight={800}
        fontSize={42}
        fill={color.text}
        letterSpacing="-0.02em"
      >
        {label}
      </text>
    ) : null}
  </g>
);
