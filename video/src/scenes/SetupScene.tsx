import { Cog, Footprints, Store, TriangleAlert, type LucideIcon } from "lucide-react";
import { AbsoluteFill } from "remotion";
import { crowd, Stampede } from "../components/art/Figure";
import { Rays, Trophy } from "../components/art/Trophy";
import { Background } from "../components/Background";
import { CameraRig } from "../components/CameraRig";
import { useBeat } from "../components/clock";
import { DotGrid, scatteredOrder } from "../components/diagram/DotGrid";
import { headline, Label, Spoken } from "../components/Kinetic";
import { SourceTag } from "../components/Labels";
import { clamp01, ease, enter, flash, lerp, ramp, times } from "../components/motion";
import { Sfx } from "../components/Sfx";
import { Shot } from "../components/Shot";
import { At, Count, IconTile } from "../components/ui";
import { color, font, HEIGHT, WIDTH, type Tone } from "../theme";

const BASE = 800;
const PER_BILLION = 1.08;

/** s1: the prize, then the only two numbers the source gives, drawn to scale from zero. */
const Prize: React.FC = () => {
  const beat = useBeat("s1");
  const at = beat.at("$480");
  const before = enter(beat.t, beat.at("Goldman"), "smooth");
  // The trophy shrinks into the heading of the chart.
  const raise = enter(beat.t, beat.at("Start") - 6, "snappy");
  const tuck = enter(beat.t, beat.at("Goldman") - 9, "smooth");
  const shine = flash(beat.t, beat.at("prize"), 20);
  const after = ramp(beat.t, [at - 4, at + 40], [0, 1], ease.out);
  const bars = [
    { x: 1190, value: 250, label: "2023", grown: before, fill: color.line },
    { x: 1510, value: 480, label: "2027, forecast", grown: after, fill: color.human },
  ];
  return (
    <>
      <Sfx name="chime" at={beat.from + beat.at("prize")} volume={0.8} />
      <Sfx name="riser" at={beat.from + at - 60} volume={0.75} />
      <Sfx name="impact" at={beat.from + at + 6} volume={0.7} />
      <At x={600} y={255} w={820} opacity={clamp01((tuck - 0.94) / 0.05)}>
        <Label size={34} style={{ paddingLeft: 68 }}>The creator economy</Label>
      </At>
      <At x={600} y={454} w={820}>
        <div style={{ ...headline, fontSize: 262, letterSpacing: "-0.055em", whiteSpace: "nowrap", opacity: before }}>
          <Count value={lerp(250, 480, after)} progress={1} prefix="$" />
          <span style={{ fontSize: 120, letterSpacing: 0 }}> B</span>
        </div>
        <div style={{ fontFamily: font.sans, fontWeight: 600, fontSize: 42, color: color.muted, marginTop: 14, opacity: before }}>
          {after > 0 ? "total market by 2027, forecast" : "total market in 2023"}
        </div>
      </At>
      <svg width={WIDTH} height={HEIGHT} style={{ position: "absolute" }}>
        <path d={`M1040 ${BASE}H${lerp(1040, 1690, before)}`} stroke={color.line} strokeWidth={4} opacity={clamp01(before * 8)} />
        <g transform={`translate(${lerp(WIDTH / 2, 216, tuck)},${lerp(445 + (1 - raise) * 260, 255, tuck)})`}>
          <g opacity={raise * (1 - tuck) * (0.75 + 0.25 * shine)}><Rays turn={beat.t * 0.35} reach={640 + 60 * shine} /></g>
          <g opacity={clamp01(raise * 2)} transform={`scale(${lerp(1.42 + 0.1 * shine, 0.135, tuck) * lerp(0.7, 1, raise)})`}><Trophy /></g>
        </g>
        {bars.map(({ x, value, label, grown, fill }) => {
          const height = value * PER_BILLION * grown;
          return (
            <g key={label} opacity={clamp01(grown * 6)}>
              <path d={`M${x - 95} ${BASE}V${BASE - height + 14}Q${x - 95} ${BASE - height} ${x - 81} ${BASE - height}H${x + 81}Q${x + 95} ${BASE - height} ${x + 95} ${BASE - height + 14}V${BASE}Z`} fill={fill} />
              <text x={x} y={BASE - height - 26} textAnchor="middle" fontFamily={font.sans} fontWeight={800} fontSize={50} fill={color.text}>${value}B</text>
              <text x={x} y={BASE + 48} textAnchor="middle" fontFamily={font.sans} fontWeight={600} fontSize={32} fill={color.muted}>{label}</text>
            </g>
          );
        })}
      </svg>
    </>
  );
};

const RANK = scatteredOrder(100, "creators");
const WINNERS = scatteredOrder(100, "winners");

/** s2 and s3: the same hundred dots, first the good news and then the odds. */
const Odds: React.FC = () => {
  const good = useBeat("s2");
  const bad = useBeat("s3");
  const isBad = bad.t >= -3;
  const light = clamp01((good.t - good.at("87%") + 3) / 42);
  const dark = ramp(bad.t, [-3, 12]);
  const four = clamp01((bad.t - bad.at("4%") + 3) / 16);
  const grid = { x: 1340, y: 478, count: 100, columns: 10, gap: 66, radius: 24 };
  return (
    <>
      <Sfx name="riser" at={good.from + good.at("87%") - 56} volume={0.5} />
      {times(7, (i) => <Sfx key={i} name="pop" at={good.from + good.at("87%") + i * 6} volume={0.55} />)}
      <Sfx name="impact" at={bad.from - 2} />
      {times(4, (i) => <Sfx key={i} name="pop" at={bad.from + bad.at("4%") + i * 4} volume={1.1} />)}
      <svg width={WIDTH} height={HEIGHT} style={{ position: "absolute" }}>
        <g opacity={1 - dark}>
          <DotGrid {...grid} lit={87} progress={light} rank={RANK} appear={enter(good.t, -6, "smooth")} />
        </g>
        <g opacity={dark}>
          <DotGrid {...grid} lit={4} progress={four} rank={WINNERS} tone="human" rest={0.75} />
        </g>
      </svg>
      <At x={590} y={460} w={760} scale={1 + 0.04 * flash(bad.t, bad.at("4%"), 10)}>
        {isBad ? (
          <div style={{ opacity: ramp(bad.t, [4, 12]) }}>
            <div style={{ ...headline, fontSize: 340, letterSpacing: "-0.06em", color: color.human, opacity: four > 0 ? 1 : 0.18 }}>4%</div>
            <div style={{ ...headline, fontSize: 60, lineHeight: 1.14, marginTop: 10 }}>of creators earn more<br />than $100,000 a year</div>
            <Label size={30} style={{ marginTop: 26 }}>1 dot = 1 in 100 creators</Label>
          </div>
        ) : (
          <>
            {/* Waits dimmed at its final value: a lit "0%" above this label would claim the opposite. */}
            <div style={{ ...headline, fontSize: 340, letterSpacing: "-0.06em", color: color.machine, opacity: light > 0 ? 1 : 0.18 }}><Count value={87} progress={light || 1} suffix="%" /></div>
            <div style={{ ...headline, fontSize: 60, lineHeight: 1.14, marginTop: 10 }}>say creative AI sped up<br />their growth</div>
            <Label size={30} style={{ marginTop: 26 }}>1 dot = 1 in 100 creators using AI</Label>
          </>
        )}
      </At>
    </>
  );
};

const runners = crowd(38, "question");

/** s4: the question the whole video answers. */
const Question: React.FC = () => {
  const beat = useBeat("s4");
  return (
    <>
      <svg width={WIDTH} height={HEIGHT} style={{ position: "absolute", overflow: "visible" }} opacity={0.85}>
        <Stampede people={runners} travel={beat.t * 19} phase={beat.t * 0.5} ground={[500, 1120]} height={[260, 520]} tint={(person) => (person.shade > 0.5 ? "#33476E" : "#263757")} />
      </svg>
      <AbsoluteFill style={{ background: `radial-gradient(60% 50% at 50% 48%, ${color.bg}D0, transparent)` }} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <Spoken beat="s4" words={[0, 4]} size={176} tone="machine" />
        <Spoken beat="s4" words={[4, 6]} size={176} tone="machine" style={{ marginTop: 8 }} />
        <Spoken beat="s4" words={[6, 14]} size={74} style={{ marginTop: 46, color: color.muted }} />
      </AbsoluteFill>
    </>
  );
};

const STOPS: { word: string; icon: LucideIcon; name: string; tone: Tone }[] = [
  { word: "street", icon: Store, name: "A street", tone: "human" },
  { word: "machine", icon: Cog, name: "A machine", tone: "machine" },
  { word: "trap", icon: TriangleAlert, name: "A trap", tone: "neutral" },
];

/** s5: the road map. The line reaches each stop as it is named. */
const RoadMap: React.FC = () => {
  const beat = useBeat("s5");
  const xs = [430, 960, 1490];
  const lead = beat.at("things");
  const reach = STOPS.reduce((so_far, { word }, i) => {
    const at = beat.at(word);
    return Math.max(so_far, ramp(beat.t, [at - 16, at], [i === 0 ? 180 : xs[i - 1]!, xs[i]!], ease.out) * (beat.t >= at - 16 ? 1 : 0));
  }, 180);
  const onward = ramp(beat.t, [beat.at("trap") + 12, beat.length + 8], [0, 1], ease.in);
  return (
    <>
      <svg width={WIDTH} height={HEIGHT} style={{ position: "absolute", overflow: "visible" }}>
        <path d={`M180 430H${WIDTH + 300}`} stroke={color.line} strokeWidth={8} strokeDasharray="4 26" strokeLinecap="round" />
        <path d={`M180 430H${lerp(reach, WIDTH + 200, onward)}`} stroke={color.text} strokeWidth={10} strokeLinecap="round" opacity={beat.t > lead - 8 ? 1 : 0} />
      </svg>
      {STOPS.map(({ word, icon, name, tone }, i) => {
        const at = beat.at(word) - 3;
        const land = enter(beat.t, at, "bouncy");
        const idle = enter(beat.t, -2 + i * 6, "snappy");
        return (
          <At key={word} x={xs[i]!} y={430} opacity={idle}>
            <Sfx name={i === 2 ? "impact" : "pop"} at={beat.from + at} volume={i === 2 ? 0.8 : 1.5} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", height: 240, transform: `scale(${lerp(0.72, 1, land)})` }}>
              <IconTile icon={land > 0.3 ? icon : undefined} size={240} tone={land > 0.3 ? tone : "neutral"} filled={land > 0.3} style={{ flexShrink: 0 }}>
                <span style={{ ...headline, fontSize: 132, color: color.muted }}>{i + 1}</span>
              </IconTile>
              <div style={{ ...headline, fontSize: 74, marginTop: 40, whiteSpace: "nowrap", opacity: land }}>{name}</div>
              <Label size={32} style={{ marginTop: 12, opacity: land }}>Chapter {i + 1}</Label>
            </div>
          </At>
        );
      })}
      <At x={960} y={176} opacity={ramp(beat.t, [2, 12])}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <Footprints size={46} color={color.muted} />
          <Label size={36}>Three things to see</Label>
        </div>
      </At>
    </>
  );
};

export const SetupScene: React.FC = () => {
  const s1 = useBeat("s1");
  const s2 = useBeat("s2");
  const s3 = useBeat("s3");
  const s4 = useBeat("s4");
  const s5 = useBeat("s5");
  return (
    <>
      <CameraRig
        background={<Background tone="human" second="machine" />}
        moves={[
          { at: s1.from + s1.at("$480"), zoom: 1.03, over: 80 },
          { at: s2.from - 6, zoom: 1, feel: "punch" },
          { at: s3.from + s3.at("4%") - 4, zoom: 1.04, feel: "punch" },
          { at: s4.from - 6, zoom: 1, feel: "punch" },
          { at: s4.from + 8, zoom: 1.05, over: 110 },
          { at: s5.from - 6, zoom: 1, feel: "punch" },
        ]}
        hits={[{ at: s3.from - 2, size: 12 }, { at: s5.from + s5.at("trap"), size: 12 }]}
      >
        <Shot from="s1" to="s2" enter="cut" exit="up"><Prize /></Shot>
        <Shot from="s2" to="s4" enter="up" exit="zoom" whoosh><Odds /></Shot>
        <Shot from="s4" to="s5" enter="zoom" exit="left"><Question /></Shot>
        <Shot from="s5" enter="right" whoosh><RoadMap /></Shot>
      </CameraRig>
      <SourceTag id="goldman" from={s1.from + s1.at("Goldman")} to={s2.from - 4} />
      <SourceTag id="adobe" from={s2.from + s2.at("87%")} to={s3.from - 4} />
      <SourceTag id="goldman" from={s3.from + s3.at("4%")} to={s4.from - 4} />
    </>
  );
};
