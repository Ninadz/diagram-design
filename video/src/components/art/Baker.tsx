import { color } from "../../theme";

const SKIN = "#FBD9A0";
const HAIR = "#7A4A10";
const CLOTH = "#FFF4DF";

/** The human in the window. Centred on x, standing on y, about 300 tall at scale 1. */
export const Baker: React.FC<{
  x: number;
  y: number;
  scale?: number;
  /** Radians of the wave; leave out to keep both arms down. */
  wave?: number;
  frame?: number;
  mood?: "smile" | "worried";
  opacity?: number;
}> = ({ x, y, scale = 1, wave, frame = 0, mood = "smile", opacity }) => {
  const blink = frame % 96 < 4 ? 0.12 : 1;
  const breathe = Math.sin(frame / 19) * 1.6;
  const elbow = [86, -96] as const;
  const angle = wave ?? 0;
  const hand = [elbow[0] + 22 + Math.sin(angle) * 26, elbow[1] - 78] as const;
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`} opacity={opacity} strokeLinecap="round">
      <g transform={`translate(0,${breathe})`}>
        <path d="M-78 0V-92Q-78 -142 -28 -146H28Q78 -142 78 -92V0Z" fill={color.human} />
        <path d="M-72 -100Q-104 -52 -70 -6" stroke={color.human} strokeWidth={30} fill="none" />
        {wave === undefined ? (
          <path d="M72 -100Q104 -52 70 -6" stroke={color.human} strokeWidth={30} fill="none" />
        ) : (
          <>
            <path
              d={`M62 -116L${elbow[0]} ${elbow[1]}L${hand[0]} ${hand[1]}`}
              stroke={color.human}
              strokeWidth={28}
              strokeLinejoin="round"
              fill="none"
            />
            <circle cx={hand[0] + 3} cy={hand[1] - 18} r={17} fill={SKIN} />
          </>
        )}
        <path d="M-46 0V-84Q-46 -98 -32 -98H32Q46 -98 46 -84V0Z" fill={CLOTH} />
        <path d="M-34 -98L-26 -144M34 -98L26 -144" stroke={CLOTH} strokeWidth={11} />
        <rect x={-22} y={-52} width={44} height={30} rx={7} fill="none" stroke="#E7C98F" strokeWidth={4} />
      </g>
      <g transform={`translate(0,${breathe * 1.5})`}>
        <path d="M-15 -160H15V-138Q0 -126 -15 -138Z" fill="#EBC283" />
        <circle cx={-46} cy={-202} r={17} fill={HAIR} />
        <circle cx={0} cy={-196} r={47} fill={HAIR} />
        <path d="M-39 -196Q-39 -232 0 -232Q39 -232 39 -196Q39 -152 0 -150Q-39 -152 -39 -196Z" fill={SKIN} />
        <path d="M-40 -206Q-14 -214 6 -232L42 -222Q46 -240 0 -246Q-48 -240 -40 -206Z" fill={HAIR} />
        <g fill={HAIR}>
          <ellipse cx={-15} cy={-190} rx={4.6} ry={5.6 * blink} />
          <ellipse cx={17} cy={-190} rx={4.6} ry={5.6 * blink} />
        </g>
        <path
          d={mood === "smile" ? "M-13 -172Q1 -160 15 -172" : "M-11 -166Q1 -174 13 -166"}
          stroke={HAIR}
          strokeWidth={4.6}
          fill="none"
        />
        <circle cx={-27} cy={-176} r={7} fill={color.human} opacity={0.35} />
        <circle cx={29} cy={-176} r={7} fill={color.human} opacity={0.35} />
        <path
          d="M-42 -230Q-66 -262 -36 -278Q-22 -304 4 -294Q34 -304 44 -276Q68 -260 42 -230Z"
          fill={CLOTH}
        />
        <path d="M-43 -238H43V-222H-43Z" fill="#F3DFB8" />
      </g>
    </g>
  );
};

/** Sourdough. `rise` 1 is a proud loaf, 0 is a pancake. */
export const Loaf: React.FC<{ x: number; y: number; scale?: number; rise: number }> = ({
  x,
  y,
  scale = 1,
  rise,
}) => {
  const top = 26 + 82 * rise;
  const dip = (1 - rise) * 15;
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`} strokeLinecap="round">
      <path
        d={`M-96 0Q-112 ${-top * 0.5} -66 ${-top * 0.86}Q-28 ${-top * 1.1} 0 ${-top + dip}Q28 ${-top * 1.1} 66 ${-top * 0.86}Q112 ${-top * 0.5} 96 0Q0 12 -96 0Z`}
        fill="#C27A1C"
      />
      <path
        d={`M-84 -6Q-94 ${-top * 0.44} -58 ${-top * 0.72}Q-24 ${-top * 0.92} 0 ${-top * 0.84 + dip}Q24 ${-top * 0.92} 58 ${-top * 0.72}Q94 ${-top * 0.44} 84 -6`}
        fill="#E4A03C"
      />
      {[-38, 0, 38].map((cut) => (
        <path
          key={cut}
          d={`M${cut - 13} ${-top * 0.36}Q${cut} ${-top * 0.74 + dip * 0.6} ${cut + 15} ${-top * 0.8 + dip * 0.7}`}
          stroke="#FCE3AE"
          strokeWidth={6}
          fill="none"
        />
      ))}
    </g>
  );
};
