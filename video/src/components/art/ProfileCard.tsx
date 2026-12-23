import type { ReactNode } from "react";
import { random } from "remotion";
import { color } from "../../theme";
import { times } from "../motion";

export const CARD = { w: 352, h: 316 } as const;

const PAPERS = ["#F59E0B", "#FDE7BF", "#E2E8F0", "#B45309", "#94A3B8", "#FFF7E8", "#D97706", "#475569"];
const INKS = ["#1E293B", "#7A4A10", "#334155", "#FFF4DF", "#0F172A", "#B45309", "#FFF7E8", "#FCD38A"];
const SKINS = ["#FBD9A0", "#C68642", "#8D5524", "#F1C27D", "#E0AC69"];
const HAIRS = ["#2A1A0A", "#7A4A10", "#0F172A", "#C2410C", "#E7D3A8"];

const pickFrom = <T,>(list: readonly T[], seed: string): T => list[Math.floor(random(seed) * list.length)]!;

/** Backdrops that could not be mistaken for each other. */
const Backdrop: React.FC<{ kind: number; ink: string }> = ({ kind, ink }) => {
  switch (kind % 6) {
    case 0:
      return <>{times(12, (i) => <path key={i} d="M0 0L-26 -230L26 -230Z" fill={ink} opacity={0.3} transform={`rotate(${i * 30})`} />)}</>;
    case 1:
      return <>{times(9, (i) => <rect key={i} x={-190 + i * 48} y={-110} width={22} height={220} fill={ink} opacity={0.28} transform="skewX(-18)" />)}</>;
    case 2:
      return <>{times(28, (i) => <circle key={i} cx={-165 + (i % 7) * 55} cy={-72 + Math.floor(i / 7) * 48} r={10} fill={ink} opacity={0.3} />)}</>;
    case 3:
      return <>{times(4, (i) => <circle key={i} r={46 + i * 34} fill="none" stroke={ink} strokeWidth={13} opacity={0.26} />)}</>;
    case 4:
      return <path d="M-180 40L-110 -40L-50 24L20 -64L90 30L180 -30V110H-180Z" fill={ink} opacity={0.36} />;
    default:
      return <>{times(24, (i) => ((i + Math.floor(i / 8)) % 2 ? <rect key={i} x={-184 + (i % 8) * 46} y={-88 + Math.floor(i / 8) * 58} width={46} height={58} fill={ink} opacity={0.25} /> : null))}</>;
  }
};

const Portrait: React.FC<{ seed: string; index: number }> = ({ seed, index }) => {
  const skin = pickFrom(SKINS, `${seed}skin`);
  const hair = pickFrom(HAIRS, `${seed}hair`);
  const shirt = pickFrom(INKS, `${seed}shirt`);
  const style = index % 7;
  const extra = index % 5;
  return (
    <g>
      <path d="M-66 92V74Q-66 40 -26 38H26Q66 40 66 74V92Z" fill={shirt} />
      {style === 0 ? <circle cy={-14} r={62} fill={hair} /> : null}
      {style === 1 ? <path d="M-46 40V-20Q-46 -62 0 -62Q46 -62 46 -20V40Z" fill={hair} /> : null}
      {style === 2 ? <path d="M-40 -34L-52 -80L-14 -58L0 -92L16 -58L54 -80L42 -34Z" fill={hair} /> : null}
      {style === 3 ? <><circle cx={-38} cy={-44} r={20} fill={hair} /><circle cx={38} cy={-44} r={20} fill={hair} /></> : null}
      <rect x={-13} y={22} width={26} height={24} fill={skin} />
      <path d="M-37 -20Q-37 -52 0 -52Q37 -52 37 -20Q37 30 0 32Q-37 30 -37 -20Z" fill={skin} />
      {style < 4 ? <path d="M-38 -18Q-30 -46 8 -46Q34 -46 38 -18Q40 -58 0 -60Q-42 -58 -38 -18Z" fill={hair} /> : null}
      {style === 4 ? <path d="M-37 -4Q-36 34 0 38Q36 34 37 -4Q22 12 0 10Q-22 12 -37 -4Z" fill={hair} /> : null}
      {style === 5 ? <><path d="M-50 -34H50V-26H-50Z" fill={hair} /><path d="M-34 -34Q-34 -78 0 -78Q34 -78 34 -34Z" fill={hair} /></> : null}
      {style === 6 ? <path d="M-40 -14Q-44 -64 0 -64Q44 -64 40 -14L30 -40H-30Z" fill={hair} /> : null}
      <circle cx={-14} cy={-10} r={4.6} fill="#1E1206" />
      <circle cx={14} cy={-10} r={4.6} fill="#1E1206" />
      <path d={extra % 2 ? "M-12 12Q0 23 12 12" : "M-10 14H11"} stroke="#1E1206" strokeWidth={4.4} fill="none" strokeLinecap="round" />
      {extra === 1 ? <g fill="none" stroke="#1E1206" strokeWidth={4}><circle cx={-15} cy={-10} r={13} /><circle cx={15} cy={-10} r={13} /></g> : null}
      {extra === 3 ? <path d="M-33 -17H33V-6Q26 4 14 2L4 -10H-4L-14 2Q-26 4 -33 -6Z" fill="#1E1206" /> : null}
      {extra === 4 ? <><path d="M-42 -14Q-42 -62 0 -62Q42 -62 42 -14" stroke="#1E1206" strokeWidth={8} fill="none" /><rect x={-50} y={-22} width={16} height={30} rx={7} fill="#1E1206" /><rect x={34} y={-22} width={16} height={30} rx={7} fill="#1E1206" /></> : null}
    </g>
  );
};

/** The face every tool draws when nobody tells it who you are. */
const Generic: React.FC = () => (
  <g fill="#C9EEFF">
    <path d="M-60 92V78Q-60 46 -24 44H24Q60 46 60 78V92Z" />
    <circle cy={-10} r={38} />
    <path d="M-12 4Q0 14 12 4" stroke={color.machineDim} strokeWidth={5} fill="none" strokeLinecap="round" />
    <circle cx={-13} cy={-14} r={4.4} fill={color.machineDim} />
    <circle cx={13} cy={-14} r={4.4} fill={color.machineDim} />
  </g>
);

/**
 * One tile in the opening wall. `same` turns it from a person into the card that
 * everybody ends up with; the swap happens mid-flip, edge-on.
 */
export const ProfileCard: React.FC<{ index: number; same: number }> = ({ index, same }) => {
  const seed = `profile${index}`;
  const paper = PAPERS[(index * 3 + 1) % PAPERS.length]!;
  const ink = INKS[(index * 3 + 1) % INKS.length]!;
  const isSame = same > 0.5;
  const turn = Math.max(0.03, Math.abs(Math.cos(Math.PI * same)));
  const wide = index % 3;
  let body: ReactNode;
  if (isSame) {
    body = (
      <>
        <rect width={CARD.w} height={CARD.h} rx={26} fill="#0D3E5C" stroke={color.machine} strokeWidth={5} />
        <g transform="translate(176,104)"><Generic /></g>
        <rect x={76} y={216} width={200} height={22} rx={11} fill={color.machine} />
        <rect x={50} y={256} width={252} height={13} rx={6} fill="#5CB9E2" opacity={0.6} />
        <rect x={86} y={280} width={180} height={13} rx={6} fill="#5CB9E2" opacity={0.6} />
      </>
    );
  } else {
    body = (
      <>
        <rect width={CARD.w} height={CARD.h} rx={index % 2 ? 26 : 6} fill={paper} />
        <g clipPath="url(#profile-clip)"><g transform="translate(176,104)"><Backdrop kind={index * 5 + 2} ink={ink} /></g></g>
        <g transform={`translate(${wide === 0 ? 92 : wide === 1 ? 176 : 256},${wide === 1 ? 104 : 112}) scale(${wide === 1 ? 1 : 1.12})`}>
          <Portrait seed={seed} index={index} />
        </g>
        <g fill={ink} transform={wide === 0 ? "translate(168,0)" : "translate(26,0)"}>
          <rect y={222} width={120 + (index % 4) * 22} height={26} rx={index % 2 ? 13 : 2} />
          <rect y={262} width={150} height={12} rx={6} opacity={0.55} />
          <rect y={284} width={104} height={12} rx={6} opacity={0.55} />
        </g>
      </>
    );
  }
  return (
    <g transform={`translate(${CARD.w / 2},0) scale(${turn},1) translate(${-CARD.w / 2},0)`}>{body}</g>
  );
};
