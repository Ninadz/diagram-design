import {
  Captions as CaptionsIcon,
  Check,
  CircleCheck,
  FilePenLine,
  Hammer,
  Lightbulb,
  MessageCircle,
  Scissors,
  Search,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { AbsoluteFill } from "remotion";
import { Baker, Loaf } from "../components/art/Baker";
import { WindowFrame } from "../components/art/WindowFrame";
import { Background } from "../components/Background";
import { CameraRig } from "../components/CameraRig";
import { ChapterCard, ChapterTag } from "../components/Chapter";
import { useBeat } from "../components/clock";
import { FlowEdge } from "../components/diagram/Flow";
import { SplitFlap, type FlapChange } from "../components/diagram/SplitFlap";
import { headline, Slam, Spoken } from "../components/Kinetic";
import { LowerThird, SourceTag } from "../components/Labels";
import { clamp01, ease, enter, flash, lerp, ramp, times } from "../components/motion";
import { Sfx } from "../components/Sfx";
import { Shot } from "../components/Shot";
import { At, IconTile, Panel, Pop, Stage, Stamp } from "../components/ui";
import { color, font, tones, type Tone } from "../theme";

const INK = "#0F172A";

type EntryText = { year: string; word: string; tone: Tone; meaning: string };

const SLOP: EntryText = {
  year: "2025",
  word: "slop",
  tone: "machine",
  meaning: "digital content of low quality that is produced usually in quantity by means of artificial intelligence",
};
const AGENCY: EntryText = {
  year: "2026",
  word: "agency",
  tone: "human",
  meaning: "the ability and freedom to exert one’s own will",
};

/** Dictionary entry with its headword left blank until it is said. */
const Entry: React.FC<{ entry: EntryText; t: number; at: number; style?: CSSProperties }> = ({ entry, t, at, style }) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      boxSizing: "border-box",
      padding: "46px 76px 0 70px",
      borderRadius: 14,
      borderLeft: `28px solid ${tones[entry.tone].main}`,
      background: "#F4F7FB",
      color: INK,
      backfaceVisibility: "hidden",
      boxShadow: "0 40px 90px rgba(3, 7, 18, 0.6)",
      ...style,
    }}
  >
    <div style={{ display: "flex", justifyContent: "space-between", fontFamily: font.mono, fontWeight: 800, fontSize: 46 }}>
      <span>Word of the year</span>
      <span>{entry.year}</span>
    </div>
    <div style={{ height: 280, display: "flex", alignItems: "flex-end", gap: 24, borderBottom: "5px solid #CBD5E1", paddingBottom: 58, boxSizing: "border-box" }}>
      {t < at ? (
        times(entry.word.length, (i) => <span key={i} style={{ width: 112, height: 15, borderRadius: 8, background: "#94A3B8" }} />)
      ) : (
        <span style={{ ...headline, color: INK, fontSize: 240, lineHeight: 0.8, letterSpacing: "-0.055em", transform: `scale(${1.4 - 0.4 * enter(t, at, "slam")})`, transformOrigin: "0 70%" }}>
          {entry.word}
        </span>
      )}
    </div>
    <div style={{ fontFamily: font.sans, fontWeight: 680, fontSize: 49, lineHeight: 1.24, letterSpacing: "-0.02em", marginTop: 26, textWrap: "balance" }}>
      <span style={{ fontFamily: font.mono, fontSize: 40, color: "#52627C", marginRight: 26 }}>noun</span>
      {entry.meaning}
    </div>
  </div>
);

/** d1: one entry turns over and becomes the other. */
const Dictionary: React.FC = () => {
  const beat = useBeat("d1");
  const slop = beat.at("slop") - 3;
  const turnAt = beat.at("For", 2) - 5;
  const agency = beat.at("agency") - 3;
  const turn = ramp(beat.t, [turnAt, turnAt + 20], [0, 180], ease.inOut);
  return (
    <>
      <Sfx name="impact" at={beat.from + slop + 2} volume={0.9} />
      <Sfx name="whoosh" at={beat.from + turnAt} volume={1.3} />
      <Sfx name="impact" at={beat.from + agency + 2} volume={0.9} />
      <Sfx name="chime" at={beat.from + agency + 2} volume={0.9} />
      <At x={960} y={492} w={1320} h={620} style={{ perspective: 2400 }}>
        <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transform: `rotateX(${turn}deg) scale(${1 - 0.12 * Math.sin((turn / 180) * Math.PI)})` }}>
          <Entry entry={SLOP} t={beat.t} at={slop} />
          <Entry entry={AGENCY} t={beat.t} at={agency} style={{ transform: "rotateX(180deg)" }} />
        </div>
      </At>
    </>
  );
};

/** d2: ten real seconds, and they have started. */
const Dial: React.FC = () => {
  const beat = useBeat("d2");
  const wind = beat.at("10-second") - 6;
  const run = beat.at("promised");
  const aside = ramp(beat.t, [beat.at("Call") - 9, beat.at("Call") + 7]);
  const left = ramp(beat.t, [wind, wind + 20], [0, 10], ease.out) - Math.max(0, beat.t - run) / 30;
  return (
    <>
      {times(6, (i) => <Sfx key={i} name="click" at={beat.from + wind + i * 3} volume={0.9} />)}
      {times(3, (i) => <Sfx key={`run${i}`} name="click" at={beat.from + run + i * 30} volume={1.5} />)}
      <Sfx name="impact" at={beat.from + beat.at("swap")} volume={0.7} />
      <At x={lerp(960, 520, aside)} y={478} scale={lerp(1, 0.94, aside)}>
        <svg width={720} height={720} viewBox="-360 -360 720 720" style={{ display: "block" }}>
          {times(60, (i) => (
            <path key={i} d="M0 -276V-336" stroke={i < left * 6 ? color.human : color.line} strokeWidth={i % 6 ? 11 : 19} strokeLinecap="round" transform={`rotate(${i * 6})`} />
          ))}
          <text y={78} textAnchor="middle" fontFamily={font.sans} fontWeight={850} fontSize={300} letterSpacing="-0.06em" fill={color.text}>{Math.ceil(left)}</text>
          <text y={150} textAnchor="middle" fontFamily={font.sans} fontWeight={700} fontSize={48} fill={color.muted}>seconds</text>
        </svg>
      </At>
      <At x={1320} y={478} w={860}>
        <Slam t={beat.t} at={beat.at("swap") - 3} size={272} tone="human" style={{ transformOrigin: "0 50%", letterSpacing: "-0.055em" }}>Swap</Slam>
        <Slam t={beat.t} at={beat.at("test", 2) - 3} size={272} style={{ transformOrigin: "0 50%", letterSpacing: "-0.055em" }}>test</Slam>
      </At>
    </>
  );
};

const TIPS = ["Be consistent", "Add value", "Know your audience"];

/** The first post: anybody could have written it. */
const AnybodysPost: React.FC<{ claimed: number }> = ({ claimed }) => (
  <Panel tone={claimed > 0.5 ? "machine" : "human"} glow={0.55} h={430} style={{ padding: "38px 54px" }}>
    <div style={{ ...headline, fontSize: 66, whiteSpace: "nowrap" }}>3 tips to grow faster</div>
    {TIPS.map((tip, i) => (
      <div key={tip} style={{ display: "flex", alignItems: "center", gap: 28, marginTop: i ? 20 : 34, fontFamily: font.sans, fontWeight: 700, fontSize: 48, letterSpacing: "-0.02em", color: "#D6DFEC" }}>
        <span style={{ width: 64, height: 64, borderRadius: 18, display: "grid", placeItems: "center", background: claimed > 0.5 ? color.machine : color.human, color: color.bg, fontWeight: 850, fontSize: 40 }}>{i + 1}</span>
        {tip}
      </div>
    ))}
  </Panel>
);

const POST = { w: 1020, h: 400 };
/** Where the second post breaks: two jagged lines from top to bottom. */
const CRACKS = [
  [[-172, -200], [-130, -128], [-188, -36], [-122, 58], [-180, 140], [-150, 200]],
  [[160, -200], [206, -122], [150, -30], [212, 70], [156, 150], [186, 200]],
] as const;

const polygon = (points: readonly (readonly [number, number])[]) => points.map((p) => p.join(",")).join(" ");

const SHARDS = [
  { word: "story", label: "Your story", x: -330, away: [-78, 4, -5], points: [[-510, -200], ...CRACKS[0], [-510, 200]] },
  { word: "numbers", label: "Your numbers", x: 6, away: [0, 26, 2], points: [...CRACKS[0], ...[...CRACKS[1]].reverse()] },
  { word: "mistake", label: "Your mistake", x: 346, away: [80, -4, 5], points: [...CRACKS[1], [510, 200], [510, -200]] },
] as const satisfies readonly { word: string; label: string; x: number; away: readonly [number, number, number]; points: readonly (readonly [number, number])[] }[];

/** The second post, drawn whole. The shards are three windows onto it. */
const BakersPost: React.FC<{ frame: number }> = ({ frame }) => (
  <>
    <rect x={-POST.w / 2} y={-POST.h / 2} width={POST.w} height={POST.h} rx={26} fill="#2A2010" />
    <rect x={-POST.w / 2} y={-POST.h / 2} width={390} height={POST.h} fill="#6B470E" />
    <Baker x={-388} y={126} scale={1.02} frame={frame} mood="worried" />
    <rect x={-POST.w / 2} y={122} width={390} height={78} fill="#241A08" />
    <Loaf x={-268} y={166} scale={0.92} rise={0} />
    <g fontFamily={font.sans} textAnchor="middle" fill={color.text}>
      <text x={10} y={38} fontWeight={850} fontSize={210} letterSpacing="-0.06em" fill="#FFC24D">31</text>
      <text x={10} y={108} fontWeight={750} fontSize={42} letterSpacing="-0.02em">of 40 loaves</text>
      <text x={10} y={158} fontWeight={750} fontSize={42} letterSpacing="-0.02em">in the bin</text>
      <text x={352} y={-42} fontWeight={850} fontSize={66} letterSpacing="-0.035em">I rushed</text>
      <text x={352} y={34} fontWeight={850} fontSize={66} letterSpacing="-0.035em">the</text>
      <text x={352} y={110} fontWeight={850} fontSize={66} letterSpacing="-0.035em">starter</text>
    </g>
    <rect x={-POST.w / 2 + 3} y={-POST.h / 2 + 3} width={POST.w - 6} height={POST.h - 6} rx={24} fill="none" stroke={color.human} strokeWidth={6} />
  </>
);

/** d3 and d4: change the name over the window and see what happens to the post. */
const SwapTest: React.FC = () => {
  const first = useBeat("d3");
  const second = useBeat("d4");
  const swap = first.at("swap") - 2;
  const works = first.at("works") - 4;
  const verdict = first.at("yours") - 4;
  const gone = ramp(second.t, [-9, 4], [0, 1], ease.in);
  const arrive = enter(second.t, -6, "snappy");
  const crack = second.at("apart") - 2;
  const signBack = second.at("mistake") + 14;
  const mend = second.at("then") - 3;
  const posted = second.at("post") - 2;
  const apart = Math.min(enter(second.t, crack, "bouncy"), 1.12) * (1 - ramp(second.t, [mend, mend + 11], [0, 1], ease.inOut));
  const changes: FlapChange[] = [
    { at: -60, text: "YOUR NAME", ink: color.human },
    { at: swap, text: "COMPETITOR", ink: color.text },
    { at: second.from - first.from + signBack, text: "YOUR NAME", ink: color.human },
  ];
  return (
    <>
      {times(9, (i) => <Sfx key={i} name="click" at={first.from + swap + i * 3} volume={0.9} />)}
      <Sfx name="pop" at={first.from + works} volume={1.4} />
      <Sfx name="impact" at={first.from + verdict + 2} volume={1} />
      <Sfx name="whoosh" at={second.from - 7} volume={1} />
      <Sfx name="impact" at={second.from + crack} volume={1.2} />
      {SHARDS.map(({ word }) => <Sfx key={word} name="pop" at={second.from + second.at(word) - 2} volume={1.5} />)}
      {times(8, (i) => <Sfx key={`back${i}`} name="click" at={second.from + signBack + i * 3} volume={0.7} />)}
      <Sfx name="chime" at={second.from + posted} volume={1.3} />
      <Stage><SplitFlap x={960} y={236} t={first.t} cells={10} changes={changes} /></Stage>
      {gone < 1 ? (
        <>
          <At x={960 - gone * 1500} y={598} w={820} rotate={-gone * 7}>
            <AnybodysPost claimed={first.t >= verdict ? 1 : 0} />
          </At>
          <Pop beat={first} at={works + 3} x={1578} y={598} sfx={null} feel="bouncy" until={verdict + 2}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
              <CircleCheck size={150} color={color.text} strokeWidth={2.2} />
              <span style={{ ...headline, fontSize: 52, whiteSpace: "nowrap" }}>Still works</span>
            </div>
          </Pop>
          <At x={960 - gone * 1500} y={600} opacity={first.t >= verdict ? 1 : 0}>
            <Stamp t={first.t} at={verdict} tone="machine" size={190}>NOT YOURS</Stamp>
          </At>
        </>
      ) : null}
      {second.t >= -6 ? (
        <Stage>
          <g transform={`translate(${960 + (1 - arrive) * 1300},568)`}>
            <defs>
              {SHARDS.map(({ word, points }) => <clipPath key={word} id={`shard-${word}`}><polygon points={polygon(points)} /></clipPath>)}
            </defs>
            {apart < 0.002 ? <BakersPost frame={second.t + 200} /> : null}
            {(apart < 0.002 ? [] : SHARDS).map(({ word, label, x, away: [dx, dy, turn], points }) => {
              const named = second.at(word) - 3;
              const lit = second.t < crack ? 1 : Math.max(ramp(second.t, [named, named + 7]), ramp(second.t, [mend, mend + 8]));
              const bump = 1 + 0.05 * flash(second.t, named, 14);
              return (
                <g key={word}>
                  <g transform={`translate(${dx * apart},${dy * apart}) rotate(${turn * apart},${x},0) translate(${x},0) scale(${bump}) translate(${-x},0)`}>
                    <g clipPath={`url(#shard-${word})`}>
                      <BakersPost frame={second.t + 200} />
                      <rect x={-520} y={-220} width={1040} height={440} fill={color.bg} opacity={0.62 * (1 - lit)} />
                    </g>
                    <polygon points={polygon(points)} fill="none" stroke="#FFE3A8" strokeWidth={6} strokeLinejoin="round" opacity={clamp01(apart * 1.4) * lit} />
                  </g>
                  <text x={x + dx * apart} y={272} textAnchor="middle" fontFamily={font.sans} fontWeight={820} fontSize={50} letterSpacing="-0.025em" fill="#FFC24D" opacity={ramp(second.t, [named, named + 6]) * (1 - ramp(second.t, [mend, mend + 6]))}>{label}</text>
                </g>
              );
            })}
            <circle r={620 * ramp(second.t, [crack, crack + 14], [0, 1], ease.out)} fill="none" stroke="#FFE3A8" strokeWidth={10} opacity={0.7 * flash(second.t, crack, 14)} />
          </g>
        </Stage>
      ) : null}
      <Pop beat={second} at={posted + 3} x={1470} y={380} sfx={null} feel="bouncy">
        <div style={{ width: 190, height: 190, borderRadius: 95, background: color.human, border: `10px solid ${color.bg}`, boxSizing: "border-box", display: "grid", placeItems: "center" }}>
          <Check size={118} color={color.bg} strokeWidth={3.6} />
        </div>
      </Pop>
    </>
  );
};

const JOBS: { word: string; icon: LucideIcon; label: string }[] = [
  { word: "research", icon: Search, label: "Research" },
  { word: "rough", icon: FilePenLine, label: "Rough drafts" },
  { word: "cuts", icon: Scissors, label: "Cuts" },
  { word: "captions", icon: CaptionsIcon, label: "Captions" },
];

const KEEP: { word: string; icon: LucideIcon; label: string }[] = [
  { word: "think", icon: Lightbulb, label: "What you think" },
  { word: "done", icon: Hammer, label: "What you’ve done" },
  { word: "answer", icon: MessageCircle, label: "How you answer" },
];

const PANE = { w: 380, h: 288 };

/** d5 and d6: the machine's jobs are the panes; what is left over is a person. */
const TwoColumns: React.FC = () => {
  const jobs = useBeat("d5");
  const keep = useBeat("d6");
  const aside = ramp(keep.t, [-10, 10]);
  const drawn = ramp(jobs.t, [-5, 32], [0, 1], ease.pen);
  const win = { x: lerp(1290, 400, aside), y: lerp(486, 560, aside), scale: lerp(1, 0.67, aside) };
  const her = enter(keep.t, 2, "smooth");
  return (
    <>
      <Sfx name="impact" at={jobs.from + jobs.at("machine")} volume={0.6} />
      {JOBS.map(({ word }) => <Sfx key={word} name="pop" at={jobs.from + jobs.at(word) - 2} volume={1.5} />)}
      <Sfx name="whoosh" at={keep.from - 8} volume={1} />
      {KEEP.map(({ word }, i) => <Sfx key={word} name={i === 2 ? "chime" : "pop"} at={keep.from + keep.at(word) - 2} volume={i === 2 ? 0.9 : 1.5} />)}
      <At x={lerp(486, 400, aside)} y={lerp(430, 268, aside)} scale={lerp(1, 0.6, aside)}>
        <Slam t={jobs.t} at={jobs.at("machine") - 3} size={152} tone="machine" style={{ letterSpacing: "-0.055em", whiteSpace: "nowrap" }}>Machine</Slam>
      </At>
      <At x={486} y={576} w={700} opacity={ramp(jobs.t, [jobs.at("survives") - 3, jobs.at("survives") + 5]) * (1 - aside)}>
        <div style={{ ...headline, fontSize: 58, lineHeight: 1.14, textAlign: "center" }}>gets everything that<br />survives the swap</div>
      </At>
      <Stage>
        <clipPath id="one-pane"><rect x={-PANE.w / 2} y={-PANE.h / 2} width={PANE.w} height={PANE.h} /></clipPath>
        <g transform={`translate(${win.x},${win.y}) scale(${win.scale})`} opacity={lerp(1, 0.75, aside)}>
          <WindowFrame x={0} y={0} w={PANE.w * 2} h={PANE.h * 2} frameTone="machine" draw={drawn}>
            {JOBS.map(({ word, icon: Glyph, label }, i) => {
              const at = jobs.at(word) - 4;
              const land = enter(jobs.t, at, "snappy");
              if (jobs.t < at) return null;
              return (
                <g key={word} transform={`translate(${((i % 2) - 0.5) * PANE.w},${(Math.floor(i / 2) - 1.5) * PANE.h})`} clipPath="url(#one-pane)">
                 <g transform={`translate(0,${(land - 1) * PANE.h})`}>
                  <rect x={-PANE.w / 2} y={-PANE.h / 2} width={PANE.w} height={PANE.h} fill={color.machine} opacity={0.24 + 0.6 * flash(jobs.t, at + 2, 16)} />
                  <Glyph x={-62} y={-98} size={124} color={color.machine} strokeWidth={2} />
                  <text y={92} textAnchor="middle" fontFamily={font.sans} fontWeight={800} fontSize={52} letterSpacing="-0.025em" fill={color.text}>{label}</text>
                 </g>
                </g>
              );
            })}
          </WindowFrame>
        </g>
        {keep.t > 0
          ? KEEP.map(({ word }, i) => (
              <FlowEdge key={word} from={{ x: 1086, y: 500 + (i - 1) * 90 }} to={{ x: 1164, y: 268 + i * 222 }} tone="human" drawn={ramp(keep.t, [keep.at(word) - 9, keep.at(word) - 1])} width={7} />
            ))
          : null}
      </Stage>
      {keep.t >= 2 ? (
        <>
          <At x={893 + (1 - her) * 1100} y={500} w={384} h={640}>
            <Panel tone="human" glow={0.6} style={{ overflow: "hidden", background: "linear-gradient(180deg, #6B470E, #3B2A10)" }}>
              <svg width={380} height={636} viewBox="-190 0 380 636" style={{ display: "block" }}>
                <text y={104} textAnchor="middle" fontFamily={font.sans} fontWeight={850} fontSize={92} letterSpacing="-0.05em" fill="#FFC24D">You</text>
                <Baker x={0} y={640} scale={1.6} frame={keep.t} wave={keep.t > keep.at("answer") - 4 ? Math.sin((keep.t - keep.at("answer")) / 4) * 0.8 : undefined} />
              </svg>
            </Panel>
          </At>
          {KEEP.map(({ word, icon, label }, i) => {
            const open = enter(keep.t, keep.at("three") - 3 + i * 4, "snappy");
            const at = keep.at(word) - 3;
            const land = enter(keep.t, at, "bouncy");
            return (
              <At key={word} x={1470} y={268 + i * 222} w={612} h={186} scale={lerp(0.8, 1, open) * (1 + 0.05 * flash(keep.t, at, 12))} opacity={clamp01(open * 1.5)}>
                <div style={{ height: "100%", boxSizing: "border-box", borderRadius: 26, border: keep.t >= at ? `4px solid ${color.human}` : `4px dashed ${color.humanDim}`, background: keep.t >= at ? color.humanDeep : "transparent", display: "flex", alignItems: "center", gap: 28, padding: "0 32px" }}>
                  {keep.t >= at ? (
                    <>
                      <div style={{ transform: `scale(${land})` }}><IconTile icon={icon} tone="human" size={112} filled /></div>
                      <span style={{ ...headline, fontSize: 46, whiteSpace: "nowrap" }}>{label}</span>
                    </>
                  ) : (
                    <span style={{ ...headline, fontSize: 96, color: color.human, opacity: 0.68, width: "100%", textAlign: "center" }}>{i + 1}</span>
                  )}
                </div>
              </At>
            );
          })}
        </>
      ) : null}
    </>
  );
};

/** d7: the picture the whole video has been walking towards. */
const Peak: React.FC = () => {
  const beat = useBeat("d7");
  const draw = ramp(beat.t, [-6, beat.at("window") + 4], [0, 1], ease.pen);
  const step = beat.at("person") - 5;
  const on = beat.at("standing");
  const light = beat.t < on ? 0 : clamp01(0.55 + 0.45 * enter(beat.t, on, "smooth"));
  const walk = ramp(beat.t, [step, step + 20], [0, 1], ease.out);
  const second = beat.at("It") - 5;
  return (
    <>
      <Sfx name="riser" at={beat.from + on - 60} volume={0.75} />
      <Sfx name="click" at={beat.from + on} volume={2.2} />
      <Sfx name="impact" at={beat.from + on} volume={0.8} />
      <Sfx name="chime" at={beat.from + on + 1} volume={1.4} />
      <AbsoluteFill style={{ background: `radial-gradient(70% 70% at 50% 42%, transparent, ${color.bgDeep})`, opacity: 0.9 - 0.4 * light }} />
      <Stage>
        <WindowFrame x={960} y={414} w={660} h={580} tone="human" frameTone="machine" draw={draw} lit={light} open>
          {beat.t >= step ? (
            <g>
              <Baker x={lerp(460, 0, walk)} y={2 - Math.abs(Math.sin(walk * Math.PI * 2)) * 10} scale={1.72} frame={beat.t} wave={beat.t > on + 6 ? Math.sin((beat.t - on) / 4.5) * 0.8 : undefined} />
              <rect x={-330} y={-580} width={660} height={580} fill={color.bgDeep} opacity={0.72 * (1 - light)} />
            </g>
          ) : null}
        </WindowFrame>
        <circle cx={960} cy={414} r={1100 * ramp(beat.t, [on, on + 22], [0.28, 1], ease.out)} fill="none" stroke="#FFE3A8" strokeWidth={9} opacity={0.5 * flash(beat.t, on, 22)} />
      </Stage>
      <At x={960} y={842} w={1700}>
        {beat.t < second ? (
          <Spoken beat="d7" words={[0, 5]} size={108} />
        ) : (
          <Spoken beat="d7" words={[5, 13]} size={88} tone="human" />
        )}
      </At>
    </>
  );
};

export const SwapScene: React.FC = () => {
  const [d1, d2, d3, d4, d5, d6, d7] = [useBeat("d1"), useBeat("d2"), useBeat("d3"), useBeat("d4"), useBeat("d5"), useBeat("d6"), useBeat("d7")];
  return (
    <>
      <CameraRig
        background={<Background tone="human" second="machine" light={0.8 - 0.65 * ramp(d7.t, [-8, 6])} />}
        moves={[
          { at: d1.from + d1.at("slop") - 3, zoom: 1.04, feel: "punch" },
          { at: d1.from + d1.at("For", 2) - 6, zoom: 1, over: 24 },
          { at: d2.from + d2.at("swap") - 3, zoom: 1.03, feel: "punch" },
          { at: d3.from - 6, zoom: 1, feel: "punch" },
          { at: d3.from + d3.at("still") - 4, zoom: 1.03, over: 50 },
          { at: d4.from - 6, zoom: 1, feel: "punch" },
          { at: d4.from + d4.at("story") - 6, zoom: 1.03, over: 80 },
          { at: d5.from - 4, zoom: 1, feel: "punch" },
          { at: d5.from + d5.at("research"), zoom: 1.02, over: 110 },
          { at: d6.from - 8, zoom: 1, over: 20 },
          { at: d7.from + d7.at("It"), zoom: 1.05, y: 520, over: 70 },
        ]}
        hits={[
          { at: d1.from + d1.at("slop"), size: 10 },
          { at: d3.from + d3.at("yours"), size: 16 },
          { at: d4.from + d4.at("apart"), size: 18 },
        ]}
      >
        <Shot from="d1" to="d2" enter="zoom" exit="down"><Dictionary /></Shot>
        <Shot from="d2" to="d3" enter="up" exit="left" whoosh><Dial /></Shot>
        <Shot from="d3" to="d5" enter="right" exit="up" whoosh><SwapTest /></Shot>
        <Shot from="d5" to="d7" enter="down" exit="fade" whoosh><TwoColumns /></Shot>
        <Shot from="d7" enter="fade"><Peak /></Shot>
      </CameraRig>
      <ChapterCard scene="swap" tone="human" />
      <AbsoluteFill style={{ opacity: 1 - ramp(d7.t, [-8, 2]) }}><ChapterTag scene="swap" tone="human" /></AbsoluteFill>
      <SourceTag id="merriamWebster" from={d1.from + 4} to={d2.from - 6} />
      <LowerThird from={d3.from + 8} to={d3.from + d3.at("If") - 4} title="The swap test" detail="Same post, new name" tone="human" bottom={228} />
    </>
  );
};
