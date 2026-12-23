import { AbsoluteFill } from "remotion";
import { Baker, Loaf } from "../components/art/Baker";
import { crowd, Figure, shadeOf, Stampede } from "../components/art/Figure";
import { GLASS, Shop } from "../components/art/Shop";
import { Background } from "../components/Background";
import { CameraRig } from "../components/CameraRig";
import { useBeat } from "../components/clock";
import { EndScreen } from "../components/EndScreen";
import { Slam } from "../components/Kinetic";
import { between, clamp01, ease, enter, flash, lerp, ramp, times } from "../components/motion";
import { Sfx } from "../components/Sfx";
import { Shot } from "../components/Shot";
import { At, Stage } from "../components/ui";
import { color, font, WIDTH } from "../theme";
import { Stock } from "./TrapScene";

const runners = crowd(58, "again");
const shoppers = crowd(30, "shoppers");

/** What is left of the bill from Chapter 1. */
const Stub: React.FC = () => (
  <g>
    <path d="M-150 -190H150V10L104 34L58 6L10 40L-40 12L-92 44L-150 18Z" fill="#F4F7FB" />
    <text y={-112} textAnchor="middle" fontFamily={font.mono} fontWeight={800} fontSize={66} fill={color.bg}>Rent</text>
    <path d="M-116 -72H116" stroke="#94A3B8" strokeWidth={6} strokeDasharray="16 12" />
    <path d="M-104 -30H104" stroke="#CBD5E1" strokeWidth={14} strokeLinecap="round" />
    <text y={136} textAnchor="middle" fontFamily={font.sans} fontWeight={850} fontSize={52} letterSpacing="-0.035em" fill={color.machine}>almost nothing</text>
  </g>
);

const PANES = [
  { word: "window", title: "Cheap", ink: color.machine },
  { word: "street", title: "Crowded", ink: "#C7D2E2" },
  { word: "recognized", title: "Recognized", ink: "#FFC24D" },
] as const;

/** e1: the question again, and the answer in three panes. */
const Answer: React.FC = () => {
  const beat = useBeat("e1");
  const why = beat.at("why") - 4;
  const build = beat.at("The") - 14;
  const aside = ramp(beat.t, [build, build + 14]);
  return (
    <>
      <Sfx name="impact" at={beat.from + why + 2} volume={0.6} />
      <Stage>
        <g opacity={lerp(1, 0.16, aside)}>
          {beat.t >= why ? (
            <text x={960} y={760} textAnchor="middle" fontFamily={font.sans} fontWeight={850} fontSize={860} fill={color.human} transform={`translate(960,480) scale(${1.4 - 0.4 * enter(beat.t, why, "slam")}) translate(-960,-480)`}>?</text>
          ) : null}
          <Stampede people={runners} travel={(beat.t + 40) * 19} phase={beat.t * 0.48} ground={[430, 1060]} height={[170, 360]} />
        </g>
      </Stage>
      {PANES.map(({ word, title, ink }, i) => {
        const at = beat.at(word) - 3;
        const lit = enter(beat.t, at, "snappy");
        const rise = enter(beat.t, build + i * 3, "smooth");
        const on = beat.t >= at;
        return (
          <At key={word} x={478 + i * 482} y={446 + (1 - rise) * 700} w={462} h={660} scale={1 + 0.03 * flash(beat.t, at, 12)} opacity={beat.t >= build ? 1 : 0}>
            <Sfx name={i === 2 ? "chime" : "pop"} at={beat.from + at} volume={i === 2 ? 1 : 1.5} />
            <div style={{ height: "100%", boxSizing: "border-box", overflow: "hidden", borderRadius: 14, border: `10px solid ${on ? (i === 2 ? "#FFE3A8" : ink) : color.line}`, background: i === 2 && on ? "linear-gradient(180deg, #B86E06, #7D4B06)" : color.bgDeep, boxShadow: i === 2 ? `0 0 ${lit * 120}px ${color.human}77` : undefined }}>
              <svg width={442} height={486} viewBox="-221 -243 442 486" style={{ display: "block", opacity: clamp01(lit * 1.4) }}>
                {i === 0 ? <g transform={`translate(0,${20 - (1 - lit) * 120}) rotate(${-3 * lit}) scale(1.08)`}><Stub /></g> : null}
                {i === 1 ? <Stampede people={shoppers} travel={beat.t * 7} phase={beat.t * 0.27} pose="walk" ground={[-40, 250]} height={[150, 300]} width={900} /> : null}
                {i === 2 ? <Baker x={0} y={250 + (1 - lit) * 200} scale={1.52} frame={beat.t} wave={Math.sin(beat.t / 4.5) * 0.8} /> : null}
              </svg>
              <div style={{ height: 154, display: "grid", placeItems: "center", background: on ? color.bg : "transparent", opacity: lit }}>
                <Slam t={beat.t} at={at} size={i === 2 ? 74 : 86} style={{ color: ink }}>{title}</Slam>
              </div>
            </div>
          </At>
        );
      })}
    </>
  );
};

const STREET = { ground: 852, scale: 0.74, gap: 324 };
/** Passers-by who stop: where they end up, and when they set off. */
const ONLOOKERS = times(9, (i) => {
  const side = i % 2 ? 1 : -1;
  return {
    side,
    x: 960 + side * (196 + Math.floor(i / 2) * 74 + between(`spot${i}`, -12, 12)),
    leaves: 150 + i * 17,
    h: between(`tall${i}`, 172, 200),
    shade: shadeOf(between(`coat${i}`, 0.3, 1)),
  };
});

/** e2 and e3: every window on the street is the same, except the one that is not. */
const LastStreet: React.FC = () => {
  const ask = useBeat("e2");
  const last = useBeat("e3");
  const pan = ramp(ask.t, [-8, ask.at("subscribe") - 2], [3560, 0], ease.out);
  const dim = last.at("Hardly") - 3;
  const on = last.at("window") - 3;
  const glow = enter(last.t, on, "smooth");
  const tail = Math.max(0, last.t - on);
  // She waves when the light comes on, and again every few seconds.
  const waving = last.t >= on && tail % 150 < 74;
  return (
    <>
      <Sfx name="whoosh" at={ask.from - 6} volume={1} />
      {times(5, (i) => <Sfx key={i} name="click" at={last.from + dim + i * 5} volume={1.2} />)}
      <Sfx name="click" at={last.from + on} volume={2} />
      <Sfx name="chime" at={last.from + on + 1} volume={1.3} />
      <Stage>
        <defs>
          <g id="last-lit"><Shop x={0} y={0} scale={STREET.scale} tone="machine" sign="Follow me" lit={0.8}><Stock /></Shop></g>
          <g id="last-dark"><Shop x={0} y={0} scale={STREET.scale} tone="machine" sign="Follow me" lit={0.06}><g opacity={0.22}><Stock /></g></Shop></g>
        </defs>
        <rect x={-500} y={STREET.ground} width={WIDTH + 1000} height={800} fill="#0B1326" />
        <rect x={-500} y={STREET.ground} width={WIDTH + 1000} height={24} fill="#22304D" />
        {times(17, (n) => {
          const i = n - 13;
          const x = 960 + i * STREET.gap + pan;
          if (i === 0 || x < -260 || x > WIDTH + 260) return null;
          const off = ramp(last.t, [dim + Math.abs(i) * 7, dim + Math.abs(i) * 7 + 6]);
          return (
            <g key={i}>
              <use href="#last-dark" x={x} y={STREET.ground} />
              <use href="#last-lit" x={x} y={STREET.ground} opacity={1 - off} />
            </g>
          );
        })}
        <Shop x={960 + pan} y={STREET.ground} scale={STREET.scale} sign="Bakery" lit={lerp(0.5, 1, glow)}>
          <Baker x={86} y={GLASS.h + 4} scale={0.57} frame={last.t + 400} wave={waving ? Math.sin(tail / 4.5) * 0.9 : undefined} />
          <Loaf x={186} y={GLASS.h - 12} scale={0.44} rise={1} />
        </Shop>
        <radialGradient id="lamplight">
          <stop offset="0" stopColor={color.human} stopOpacity={0.5} />
          <stop offset="1" stopColor={color.human} stopOpacity={0} />
        </radialGradient>
        <ellipse cx={934} cy={STREET.ground + 16} rx={640} ry={92} fill="url(#lamplight)" opacity={glow} />
        {ONLOOKERS.map(({ side, x, leaves, h, shade }, i) => {
          if (last.t < leaves) return null;
          const start = side < 0 ? -120 : WIDTH + 120;
          const at = ramp(last.t, [leaves, leaves + Math.abs(x - start) / 7.4], [start, x], ease.out);
          const arrived = Math.abs(at - x) < 1.5;
          return <Figure key={i} x={at} y={STREET.ground + 26 + (i % 3) * 13} h={h} pose={arrived ? "stand" : "walk"} phase={arrived ? 0 : at * 0.043} flip={side > 0} tint={shade} />;
        })}
      </Stage>
    </>
  );
};

export const OutroScene: React.FC = () => {
  const [e1, e2, e3] = [useBeat("e1"), useBeat("e2"), useBeat("e3")];
  return (
    <>
      <CameraRig
        background={<Background tone="human" second="machine" light={0.75} />}
        drift={1 - ramp(e2.t, [0, 30])}
        moves={[
          { at: e1.from + e1.at("why") - 3, zoom: 1.04, feel: "punch" },
          { at: e1.from + e1.at("The") - 12, zoom: 1, feel: "punch" },
          { at: e1.from + e1.at("recognized"), zoom: 1.03, over: 60 },
          { at: e2.from - 6, zoom: 1, feel: "punch" },
          { at: e3.from + e3.at("Hardly"), zoom: 1.09, over: 440 },
        ]}
        hits={[{ at: e1.from + e1.at("why"), size: 12 }]}
      >
        <Shot from="e1" to="e2" enter="cut" exit="up"><Answer /></Shot>
        <Shot from="e2" enter="up"><LastStreet /></Shot>
      </CameraRig>
      <AbsoluteFill style={{ background: `linear-gradient(180deg, ${color.bgDeep}B0, transparent 48%)`, opacity: ramp(e2.t, [0, 40]) }} />
      <EndScreen
        subscribeAt={e2.from + e2.at("subscribe") - 14}
        nextAt={e2.from + e2.at("next") - 4}
        recommendedAt={e2.from + e2.at("video") + 6}
        pulseAt={e2.from + e2.at("right") - 1}
      />
    </>
  );
};

