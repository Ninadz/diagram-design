import { color, tones, type Tone } from "../../theme";

/** What a post looks like from a distance: a picture and two lines of text. */
export const MiniPost: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  tone?: Tone;
  rotate?: number;
  opacity?: number;
}> = ({ x, y, w, h, tone = "machine", rotate = 0, opacity }) => {
  const { main, dim, deep } = tones[tone];
  const pad = w * 0.08;
  const picture = h * 0.56;
  return (
    <g transform={`translate(${x},${y}) rotate(${rotate})`} opacity={opacity}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={w * 0.08} fill={deep} stroke={main} strokeWidth={w * 0.03} />
      <rect x={-w / 2 + pad} y={-h / 2 + pad} width={w - pad * 2} height={picture} rx={w * 0.04} fill={dim} />
      <circle cx={w * 0.2} cy={-h / 2 + pad + picture * 0.32} r={w * 0.07} fill={main} />
      <path
        d={`M${-w / 2 + pad} ${-h / 2 + pad + picture}L${-w * 0.16} ${-h / 2 + pad + picture * 0.42}L${w * 0.08} ${-h / 2 + pad + picture * 0.8}L${w * 0.2} ${-h / 2 + pad + picture * 0.62}L${w / 2 - pad} ${-h / 2 + pad + picture}Z`}
        fill={main}
        opacity={0.75}
      />
      <rect x={-w / 2 + pad} y={h / 2 - h * 0.25} width={w * 0.7} height={h * 0.065} rx={h * 0.03} fill={color.text} opacity={0.9} />
      <rect x={-w / 2 + pad} y={h / 2 - h * 0.14} width={w * 0.48} height={h * 0.065} rx={h * 0.03} fill={main} opacity={0.7} />
    </g>
  );
};

const ticketPath = (w: number, h: number): string => {
  const notch = h * 0.2;
  const r = h * 0.16;
  const [x, y] = [w / 2, h / 2];
  return [
    `M${-x + r} ${-y}H${x - r}Q${x} ${-y} ${x} ${-y + r}`,
    `V${-notch}A${notch} ${notch} 0 0 0 ${x} ${notch}V${y - r}Q${x} ${y} ${x - r} ${y}`,
    `H${-x + r}Q${-x} ${y} ${-x} ${y - r}V${notch}A${notch} ${notch} 0 0 0 ${-x} ${-notch}V${-y + r}Q${-x} ${-y} ${-x + r} ${-y}Z`,
  ].join("");
};

/** One audition. `works` turns it into one that taught you something. */
export const Ticket: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  tone?: Tone;
  scale?: number;
  opacity?: number;
  works?: number;
}> = ({ x, y, w, h, tone = "machine", scale = 1, opacity, works = 0 }) => (
  <g transform={`translate(${x},${y}) scale(${scale * (1 + 0.16 * works)})`} opacity={opacity}>
    <path d={ticketPath(w, h)} fill={works > 0.5 ? color.text : tones[tone].main} />
    {works > 0.5 ? (
      <path d={`M${-h * 0.24} 0L${-h * 0.05} ${h * 0.2}L${h * 0.28} ${-h * 0.2}`} stroke={color.bg} strokeWidth={h * 0.14} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    ) : (
      <path d={`M${-w * 0.22} ${-h * 0.5}V${h * 0.5}`} stroke={color.bg} strokeWidth={h * 0.07} strokeDasharray={`${h * 0.12} ${h * 0.1}`} opacity={0.55} />
    )}
  </g>
);
