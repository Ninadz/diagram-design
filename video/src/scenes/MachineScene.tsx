import {
  AudioLines,
  Captions as CaptionsIcon,
  Crown,
  Images,
  Lightbulb,
  Mail,
  MessageSquare,
  PenLine,
  Scissors,
  Search,
  type LucideIcon,
} from "lucide-react";
import { AbsoluteFill } from "remotion";
import { Baker, Loaf } from "../components/art/Baker";
import { Bust, crowd, Figure, shadeOf, Stampede } from "../components/art/Figure";
import { BELT_END, CHUTE, Conveyor, Machine, MOUTH, onMachine } from "../components/art/Machine";
import { MiniPost, Ticket } from "../components/art/Post";
import { WindowFrame } from "../components/art/WindowFrame";
import { Background } from "../components/Background";
import { CameraRig } from "../components/CameraRig";
import { ChapterCard, ChapterTag } from "../components/Chapter";
import { useBeat } from "../components/clock";
import { scatteredOrder } from "../components/diagram/DotGrid";
import { FlowEdge, FlowNode } from "../components/diagram/Flow";
import { headline, Label, Spoken, Strike } from "../components/Kinetic";
import { LowerThird, SourceTag } from "../components/Labels";
import { between, clamp01, ease, enter, flash, lerp, ramp, times } from "../components/motion";
import { Sfx } from "../components/Sfx";
import { Shot } from "../components/Shot";
import { AppWindow, At, Count, IconTile, Meter, Panel, Pop, Stage, Typed } from "../components/ui";
import { color, font, WIDTH } from "../theme";

/** b1: an empty window, and the machine somebody draws to fill it. */
const Blueprint: React.FC = () => {
  const beat = useBeat("b1");
  const build = beat.at("build") - 5;
  const fill = beat.at("fill") - 4;
  const aside = enter(beat.t, build - 8, "smooth");
  const draw = ramp(beat.t, [build, fill], [0, 1], ease.inOut);
  const solid = ramp(beat.t, [fill - 6, fill + 3]);
  const turn = Math.max(0, beat.t - fill + 4) * 6;
  const machine = { x: 676, y: 476, scale: 1.1 };
  const pane = { x: lerp(960, 1456, aside), y: 468, w: 480, h: 480 };
  const start = onMachine(machine, CHUTE);
  const end = onMachine(machine, BELT_END);
  return (
    <>
      <Sfx name="riser" at={beat.from + fill - 60} volume={0.6} />
      <Sfx name="click" at={beat.from + fill} volume={1.6} />
      <Stage>
        {[-1, 1].map((side) => (
          <WindowFrame key={side} x={960 + side * 640} y={468} w={400} h={400} frameTone="neutral" opacity={0.28 * (1 - ramp(beat.t, [build - 14, build - 2]))} />
        ))}
        <Machine {...machine} draw={draw} solid={solid} turn={turn} />
        <WindowFrame {...pane} />
        {times(4, (i) => {
          const at = fill + i * 6;
          const ride = ramp(beat.t, [at, at + 7], [0, 1], ease.linear);
          const hop = ramp(beat.t, [at + 7, at + 16], [0, 1], ease.out);
          if (beat.t < at) return null;
          const goal = { x: pane.x + (i % 2 ? 120 : -120), y: pane.y + (i < 2 ? -120 : 120) };
          const x = lerp(lerp(start.x, end.x, ride), goal.x, hop);
          const y = lerp(start.y - 52, goal.y, hop) - Math.sin(Math.PI * hop) * 70;
          return (
            <g key={i}>
              <Sfx name="pop" at={beat.from + at + 13} volume={1.2} />
              <MiniPost x={x} y={y} w={lerp(84, 186, hop)} h={lerp(88, 194, hop)} />
            </g>
          );
        })}
      </Stage>
      <Pop beat={beat} at={beat.at("free")} until={build} x={1196} y={262} rotate={7}>
        <div style={{ background: "#F4F7FB", color: color.bg, borderRadius: 12, padding: "16px 26px", fontFamily: font.mono, fontWeight: 800, fontSize: 36, whiteSpace: "nowrap" }}>
          Rent: almost $0
        </div>
      </Pop>
    </>
  );
};

/** b2, first half: one idea drops into the hopper and everything starts to turn. */
const IdeaIn: React.FC = () => {
  const beat = useBeat("b2");
  const drop = beat.at("goes") - 6;
  const land = beat.at("in") + 2;
  const fall = ramp(beat.t, [drop, land], [0, 1], ease.in);
  const machine = { x: 1010, y: 574, scale: 0.96 };
  const mouth = onMachine(machine, MOUTH);
  const turn = Math.max(0, beat.t) * 1.2 + Math.max(0, beat.t - land) * 6;
  const jolt = flash(beat.t, land, 12);
  return (
    <>
      <Sfx name="pop" at={beat.from + beat.at("One") - 3} volume={1.4} />
      <Sfx name="impact" at={beat.from + land} volume={0.6} />
      <At
        x={mouth.x}
        y={lerp(212, mouth.y + 176, fall)}
        w={220}
        h={188}
        scale={enter(beat.t, beat.at("One") - 4, "bouncy") * lerp(1, 0.72, fall)}
        opacity={beat.t >= beat.at("One") - 4 && fall < 1 ? 1 : 0}
      >
        <Panel tone="human" glow={0.8} style={{ display: "grid", placeItems: "center", background: color.human }}>
          <Lightbulb size={96} color={color.bg} strokeWidth={2} />
          <div style={{ ...headline, fontSize: 38, color: color.bg, marginTop: -14 }}>One idea</div>
        </Panel>
      </At>
      <Stage>
        <Machine {...machine} y={machine.y + jolt * 9} turn={turn} />
      </Stage>
    </>
  );
};

/** b2, second half: what the baker wants, typed as she says it. */
const Prompt: React.FC = () => {
  const beat = useBeat("b2");
  const flat = beat.at("flat") - 2;
  const typed = ramp(beat.t, [beat.at("baker"), beat.at("flat") + 10], [0, 1], ease.linear);
  const sink = enter(beat.t, flat, "bouncy");
  return (
    <>
      <Sfx name="impact" at={beat.from + flat} volume={0.5} />
      {times(9, (i) => <Sfx key={i} name="click" at={beat.from + beat.at("baker") + i * 14} volume={0.4} />)}
      <At x={624} y={470} w={880} h={440}>
        <AppWindow title="content-machine" w={880} h={440}>
          <div style={{ padding: "40px 44px", fontFamily: font.mono, fontWeight: 600, fontSize: 43, lineHeight: 1.55, color: color.text }}>
            <span style={{ color: color.machine }}>$ </span>
            <Typed text={"make-video --idea\n  \"Why does my sourdough\n   keep coming out flat?\""} progress={typed} />
          </div>
        </AppWindow>
      </At>
      <At x={1440} y={470} w={600} h={640}>
        <Panel tone="human" glow={0.4} style={{ overflow: "hidden", background: `linear-gradient(180deg, #5C3E0C, ${color.humanDeep})` }}>
          <svg width={596} height={636}>
            <Baker x={298} y={480} scale={1.36} frame={beat.t} mood={sink > 0.4 ? "worried" : "smile"} />
            <rect y={476} width={600} height={170} fill="#241A08" />
            <rect y={470} width={600} height={14} fill={color.humanDim} />
            <Loaf x={298} y={540} scale={1.75} rise={lerp(1, 0, Math.min(1.12, sink))} />
          </svg>
        </Panel>
      </At>
    </>
  );
};

const STEPS: { word: string; icon: LucideIcon; label: string }[] = [
  { word: "research", icon: Search, label: "Research" },
  { word: "script", icon: PenLine, label: "Script" },
  { word: "audio", icon: AudioLines, label: "Clean audio" },
  { word: "cuts", icon: Scissors, label: "Cut" },
  { word: "captions", icon: CaptionsIcon, label: "Captions" },
];

const CLIPS = [
  { w: 214, gap: 74, caption: "Your loaf" },
  { w: 190, gap: 96, caption: "is flat" },
  { w: 248, gap: 64, caption: "because the" },
  { w: 178, gap: 84, caption: "starter" },
  { w: 152, gap: 0, caption: "is cold" },
];

/** b3: the assembly line, with the video itself taking shape underneath. */
const AssemblyLine: React.FC = () => {
  const beat = useBeat("b3");
  const on = STEPS.map(({ word }) => enter(beat.t, beat.at(word) - 4, "snappy"));
  const node = (i: number) => ({ x: 330 + i * 315, y: 292 });
  const cut = ramp(beat.t, [beat.at("cuts") - 2, beat.at("pauses") + 8], [0, 1], ease.inOut);
  const clean = ramp(beat.t, [beat.at("cleans"), beat.at("audio") + 10]);
  const script = ramp(beat.t, [beat.at("roughs"), beat.at("script") + 12], [0, 1], ease.linear);
  let before = 0;
  let after = 0;
  const clips = CLIPS.map((clip) => {
    const placed = { ...clip, x: lerp(before, after, cut), gapNow: clip.gap * (1 - cut) };
    before += clip.w + clip.gap;
    after += clip.w + 7;
    return placed;
  });
  return (
    <>
      <Stage>
        {STEPS.slice(1).map((step, i) => (
          <FlowEdge key={step.word} from={{ x: node(i).x + 120, y: 292 }} to={{ x: node(i + 1).x - 120, y: 292 }} drawn={ramp(beat.t, [beat.at(step.word) - 16, beat.at(step.word) - 4])} width={7} />
        ))}
      </Stage>
      {STEPS.map(({ word, icon, label }, i) => (
        <div key={word}>
          <Sfx name={i === 3 ? "click" : "pop"} at={beat.from + beat.at(word) - 4} volume={i === 3 ? 2 : 1.4} />
          <FlowNode {...node(i)} icon={icon} label={label} on={on[i]!} appear={enter(beat.t, -4 + i * 3, "snappy")} w={240} h={206} />
        </div>
      ))}
      <At x={960} y={634} w={1500} h={392} opacity={enter(beat.t, 2, "smooth")}>
        <AppWindow title="why-your-sourdough-is-flat.mp4" w={1500} h={392}>
          <svg width={1496} height={330}>
            {["Script", "Audio", "Captions"].map((name, i) => (
              <g key={name}>
                <text x={40} y={[70, 176, 282][i]} fontFamily={font.mono} fontWeight={600} fontSize={29} fill={color.muted}>{name}</text>
                <path d={`M226 ${[112, 226, 330][i]}H1496`} stroke={color.line} strokeWidth={2} opacity={i < 2 ? 0.6 : 0} />
              </g>
            ))}
            <g transform="translate(238,0)">
              {clips.map((clip, c) => {
                const written = clamp01(script * CLIPS.length - c);
                const said = enter(beat.t, beat.at("captions") - 2 + c * 3, "bouncy");
                return (
                  <g key={c} transform={`translate(${clip.x},0)`}>
                    {[0, 1].map((row) => (
                      <rect key={row} y={38 + row * 27} width={Math.max(0, (clip.w - (row ? 58 : 12)) * clamp01(written * 2 - row))} height={14} rx={7} fill={row ? color.faint : color.muted} />
                    ))}
                    <rect y={126} width={clip.w} height={86} rx={12} fill={color.machineDeep} opacity={0.4 + 0.6 * clean} />
                    {times(Math.floor(clip.w / 11), (i) => {
                      const voice = 10 + 54 * Math.abs(Math.sin(i * 0.61 + c * 2.1) * Math.cos(i * 0.23 + c));
                      const hiss = between(`${c}-${i}-${Math.floor(beat.t / 2)}`, 6, 46) * (1 - clean);
                      const h = Math.min(76, voice + hiss);
                      return <rect key={i} x={5 + i * 11} y={169 - h / 2} width={6} height={h} rx={3} fill={clean > 0.5 ? color.machine : color.faint} />;
                    })}
                    {clip.gap && clip.gapNow > 6 ? (
                      <g transform={`translate(${clip.w + 4},126)`} opacity={1 - cut}>
                        <rect width={Math.max(0, clip.gapNow - 8)} height={86} rx={9} fill="none" stroke={color.line} strokeWidth={3} strokeDasharray="8 8" />
                        <text x={(clip.gapNow - 8) / 2} y={52} textAnchor="middle" fontFamily={font.sans} fontWeight={650} fontSize={24} fill={color.muted}>um</text>
                      </g>
                    ) : null}
                    {said > 0.02 ? (
                      <g transform={`translate(${clip.w / 2},270) scale(${said})`}>
                        <rect x={-clip.w / 2 + 3} y={-27} width={clip.w - 6} height={54} rx={14} fill={color.machine} />
                        <text y={10} textAnchor="middle" fontFamily={font.sans} fontWeight={800} fontSize={27} fill={color.bg}>{clip.caption}</text>
                      </g>
                    ) : null}
                  </g>
                );
              })}
              <path d={`M${ramp(beat.t, [0, beat.length], [0, 1240], ease.linear)} 14V312`} stroke={color.text} strokeWidth={4} />
            </g>
          </svg>
        </AppWindow>
      </At>
    </>
  );
};

const VIDEO = { x: 442, y: 430, w: 500, h: 292 };

/** b4: one video in, ten posts out, and there really are ten. */
const FanOut: React.FC = () => {
  const beat = useBeat("b4");
  const shorts = beat.at("shorts") - 4;
  const formats: { word: string; icon: LucideIcon; label: string; x: number }[] = [
    { word: "carousel", icon: Images, label: "Carousel", x: 1010 },
    { word: "newsletter", icon: Mail, label: "Newsletter", x: 1310 },
    { word: "thread", icon: MessageSquare, label: "Thread", x: 1610 },
  ];
  const source = { x: VIDEO.x + VIDEO.w / 2, y: VIDEO.y };
  const inward = beat.at("One", 2);
  const outward = beat.at("Ten");
  return (
    <>
      <Sfx name="whoosh" at={beat.from + beat.at("slices")} />
      <Stage>
        {times(6, (i) => <FlowEdge key={i} from={source} to={{ x: 926 + i * 146, y: 268 }} drawn={ramp(beat.t, [shorts - 10 + i * 3, shorts + 2 + i * 3])} width={5} />)}
        {formats.map(({ word, x }) => <FlowEdge key={word} from={source} to={{ x: x - 130, y: 590 }} drawn={ramp(beat.t, [beat.at(word) - 14, beat.at(word) - 2])} width={5} />)}
      </Stage>
      <At x={VIDEO.x} y={VIDEO.y} w={VIDEO.w} h={VIDEO.h} scale={1 + 0.04 * flash(beat.t, beat.at("slices"), 14)}>
        <Panel tone="machine" glow={0.45} style={{ overflow: "hidden", background: color.machineDeep }}>
          <svg width={496} height={288}>
            <Baker x={150} y={290} scale={0.84} frame={beat.t} />
            <Loaf x={338} y={232} scale={1.05} rise={0} />
            <rect x={262} y={36} width={196} height={18} rx={9} fill={color.text} /><rect x={262} y={68} width={132} height={18} rx={9} fill={color.machine} />
            <circle cx={440} cy={246} r={27} fill={color.text} /><path d="M432 233L453 246L432 259Z" fill={color.bg} />
          </svg>
        </Panel>
      </At>
      <At x={VIDEO.x} y={VIDEO.y + 184}><Label size={32}>1 video</Label></At>
      {times(6, (i) => (
        <Pop key={i} beat={beat} at={shorts + 5 + i * 3} x={926 + i * 146} y={268} w={126} h={224} volume={0.9}>
          <Panel tone="machine" glow={0.2} style={{ overflow: "hidden", background: color.machineDeep }}>
            <svg width={122} height={220}>
              <Loaf x={61} y={140} scale={0.46} rise={[0, 0.3, 0.9, 0.1, 0.6, 1][i]!} />
              <rect x={16} y={164} width={90} height={11} rx={5} fill={color.text} /><rect x={16} y={184} width={58} height={11} rx={5} fill={color.machine} />
              <circle cx={61} cy={50} r={20} fill={color.text} /><path d="M55 40L71 50L55 60Z" fill={color.bg} />
            </svg>
          </Panel>
        </Pop>
      ))}
      <At x={1291} y={414} opacity={enter(beat.t, shorts + 24)}><Label size={32}>6 shorts</Label></At>
      {formats.map(({ word, icon, label, x }) => (
        <Pop key={word} beat={beat} at={beat.at(word)} x={x} y={590} w={262} h={216} volume={1.3}>
          <Panel tone="machine" glow={0.25} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18 }}>
            <IconTile icon={icon} size={96} />
            <div style={{ fontFamily: font.sans, fontWeight: 750, fontSize: 34, color: color.text }}>{label}</div>
          </Panel>
        </Pop>
      ))}
      <Pop beat={beat} at={inward} x={VIDEO.x} y={782} sfx="impact" volume={0.45} feel="slam">
        <div style={{ ...headline, fontSize: 98, color: color.human, whiteSpace: "nowrap", wordSpacing: "0.1em" }}>1 idea in</div>
      </Pop>
      <Pop beat={beat} at={outward} x={1310} y={782} sfx="impact" volume={0.6} feel="slam">
        <div style={{ ...headline, fontSize: 98, color: color.machine, whiteSpace: "nowrap", wordSpacing: "0.06em" }}>10 posts out</div>
      </Pop>
    </>
  );
};

const DRAFT = [
  { text: "In today's fast-paced world,", edit: "strike" },
  { text: "sourdough is more than bread.", edit: "strike" },
  { text: "It is a journey.", edit: "strike" },
  { text: "Let's unlock five tips.", edit: "swap" },
] as const;

/** b5: a machine draft, and the human who has to fix it. */
const Edited: React.FC = () => {
  const beat = useBeat("b5");
  const first = beat.at("hands-free") - 2;
  const share = ramp(beat.t, [beat.at("half") - 6, beat.at("half") + 28], [0, 1], ease.out);
  const fast = beat.at("fast") - 6;
  const note = beat.at("editing") - 4;
  return (
    <>
      {[0, 1, 2, 3].map((i) => <Sfx key={i} name="click" at={beat.from + (i < 3 ? first + i * 9 : beat.at("needs"))} volume={1.1} />)}
      {[0, 1, 2].map((i) => <Sfx key={i} name="whoosh" at={beat.from + fast + i * 8} volume={0.9} />)}
      {times(4, (n) => {
        // The approved draft shoots off, and three more go past in its place.
        const away = ramp(beat.t, [fast + n * 8, fast + n * 8 + 13], [0, 1], ease.in);
        const here = n === 0 ? 1 : ramp(beat.t, [fast + (n - 1) * 8 + 4, fast + n * 8 + 2], [0, 1], ease.out);
        if (here <= 0 || (away >= 1 && n < 3)) return null;
        return (
          <At key={n} x={592 - (n < 3 ? away * 1300 : 0)} y={468 + (1 - here) * 760} w={820} h={620} rotate={n < 3 ? -away * 16 : 0}>
            <Panel tone="neutral" style={{ padding: "44px 52px", background: "#F4F7FB", border: "2px solid #CBD5E1" }}>
              <div style={{ fontFamily: font.mono, fontWeight: 700, fontSize: 28, color: "#0369A1" }}>{`Draft ${n + 1}, written by the machine`}</div>
              <div style={{ borderTop: "4px dashed #94A3B8", margin: "26px 0 22px" }} />
              {n === 0
                ? DRAFT.map((line, i) => {
                    const at = line.edit === "swap" ? beat.at("needs") : first + i * 9;
                    return (
                      <div key={line.text} style={{ ...headline, letterSpacing: "-0.02em", fontWeight: 700, fontSize: 45, lineHeight: "76px", color: "#0F172A" }}>
                        <Strike t={beat.t} at={at} tone="human">{line.text}</Strike>
                      </div>
                    );
                  })
                : times(4, (i) => <div key={i} style={{ height: 26, borderRadius: 13, width: [610, 520, 660, 430][(i + n) % 4], background: i === 0 ? "#0F172A" : "#94A3B8", margin: "26px 0 48px" }} />)}
              {n === 0 ? (
                <div style={{ fontFamily: font.sans, fontStyle: "italic", fontWeight: 800, fontSize: 50, letterSpacing: "-0.02em", color: "#B45309", marginTop: 26, transform: `rotate(-2deg) scale(${lerp(1.3, 1, enter(beat.t, note, "slam"))})`, transformOrigin: "0 50%", opacity: ramp(beat.t, [note, note + 4]) }}>
                  Say what went wrong!
                </div>
              ) : null}
            </Panel>
          </At>
        );
      })}
      <At x={1396} y={452} w={660} opacity={ramp(share * 100, [0, 5])}>
        <div style={{ ...headline, fontSize: 290, letterSpacing: "-0.06em", color: color.human }}><Count value={57} progress={share} suffix="%" /></div>
        <Meter value={0.57} progress={share} tone="human" w={640} h={34} />
        <div style={{ ...headline, fontSize: 54, lineHeight: 1.16, marginTop: 34 }}>say AI’s output still<br />needs real editing</div>
      </At>
    </>
  );
};

/** Height of the post on trial, and the middle of its audience. */
const STAGE_Y = 492;
const RINGS = [
  { count: 9, rx: 262, ry: 178 },
  { count: 19, rx: 478, ry: 268 },
  { count: 31, rx: 716, ry: 346 },
];

const Audience: React.FC<{ lit: (ring: number, order: number) => number; t: number }> = ({ lit, t }) => (
  <>
    {RINGS.map(({ count, rx, ry }, ring) =>
      times(count, (i) => {
        const angle = (i / count) * Math.PI * 2 - Math.PI / 2 + ring * 0.17;
        const x = 960 + Math.cos(angle) * rx;
        const y = STAGE_Y + Math.sin(angle) * ry;
        if (x < 620 && y < 290) return null;
        const on = clamp01(lit(ring, i / count));
        const hop = Math.sin(Math.PI * on) * 14 + (on >= 1 ? Math.max(0, Math.sin(t / 5 + i * 1.7)) * 4 : 0);
        return <Bust key={`${ring}-${i}`} x={x} y={y + 24 - hop} size={64} tint={on > 0.5 ? color.machine : color.line} />;
      }),
    )}
  </>
);

const Reel: React.FC<{ rise: number }> = ({ rise }) => (
  <Panel tone="machine" glow={0.8} style={{ overflow: "hidden", background: color.machineDeep }}>
    <svg width={156} height={236}>
      <Loaf x={78} y={142} scale={0.6} rise={rise} />
      <rect x={18} y={172} width={120} height={14} rx={7} fill={color.text} /><rect x={18} y={196} width={76} height={14} rx={7} fill={color.machine} />
      <circle cx={78} cy={50} r={25} fill={color.text} /><path d="M70 37L91 50L70 63Z" fill={color.bg} />
    </svg>
  </Panel>
);

/** b6: every post auditions in front of a small crowd first. */
const Audition: React.FC = () => {
  const beat = useBeat("b6");
  const cues = [beat.at("small") - 4, beat.at("bigger") - 6, beat.at("bigger", 2) - 6];
  const stop = beat.at("stop");
  const second = beat.at("If", 2) - 6;
  const bored = beat.at("don't") - 2;
  const vanish = beat.at("quietly");
  const again = beat.t >= second;
  const gone = ramp(beat.t, [vanish, beat.at("disappears") + 14], [0, 1], ease.inOut);
  const lit = (ring: number, order: number) =>
    again
      ? ring === 0
        ? clamp01((beat.t - second - order * 5) / 6) * (1 - clamp01((beat.t - bored - order * 22) / 7))
        : 0
      : clamp01((beat.t - cues[ring]! - order * 12) / 9);
  return (
    <>
      <Sfx name="impact" at={beat.from + beat.at("audition") - 3} volume={0.55} />
      {cues.map((at, ring) => <Sfx key={at} name="pop" at={beat.from + at} volume={1.2 + ring * 0.4} />)}
      <Sfx name="chime" at={beat.from + cues[2]! + 8} volume={0.8} />
      <Sfx name="whoosh" at={beat.from + second - 2} />
      <AbsoluteFill style={{ background: `radial-gradient(34% 44% at 50% 45%, ${color.machine}38, transparent)`, opacity: (again ? 1 - gone : enter(beat.t, beat.at("audition") - 4, "smooth")) }} />
      <Stage>
        {RINGS.map(({ rx, ry }, ring) => (
          <ellipse key={ring} cx={960} cy={STAGE_Y} rx={rx} ry={ry} fill="none" stroke={lit(ring, 0) > 0.5 ? color.machine : color.line} strokeWidth={3} strokeDasharray="4 16" opacity={0.7} />
        ))}
        {[0, 11].map((lag) => {
          const wave = (beat.t - stop - lag) / 26;
          return !again && wave > 0 && wave < 1 ? <ellipse key={lag} cx={960} cy={STAGE_Y} rx={90 + wave * 360} ry={100 + wave * 220} fill="none" stroke={color.machine} strokeWidth={9 * (1 - wave)} opacity={1 - wave} /> : null;
        })}
        <Audience lit={lit} t={beat.t} />
      </Stage>
      {again ? (
        <At x={960} y={STAGE_Y} w={160} h={240} scale={enter(beat.t, second, "snappy") * (1 - 0.45 * gone)} opacity={1 - gone} style={{ filter: `saturate(${1 - gone})` }}><Reel rise={0.9} /></At>
      ) : (
        <At x={960} y={STAGE_Y} w={160} h={240} scale={enter(beat.t, beat.at("post") - 6, "bouncy") * (1 + 0.05 * flash(beat.t, stop, 14))}><Reel rise={0} /></At>
      )}
    </>
  );
};

/** b7: the line the chapter turns on. */
const Attempts: React.FC = () => {
  const beat = useBeat("b7");
  const slam = beat.at("attempts") - 3;
  const strike = beat.at("It") - 6;
  if (beat.t < beat.at("AI") - 4) {
    return (
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: "0 260px" }}>
        <Spoken beat="b7" words={[0, 7]} size={128} />
      </AbsoluteFill>
    );
  }
  const burst = ramp(beat.t, [slam, slam + 22], [0, 1], ease.out);
  return (
    <>
      <Sfx name="click" at={beat.from + strike} volume={1.8} />
      <Sfx name="impact" at={beat.from + slam + 1} volume={1.3} />
      <Stage>
        {burst > 0
          ? times(44, (i) => {
              const angle = i * 2.39996;
              const reach = 300 + 860 * Math.sqrt((i + 1) / 44);
              return <Ticket key={i} x={960 + Math.cos(angle) * reach * burst} y={700 + Math.sin(angle) * reach * 0.72 * burst} w={104} h={54} scale={0.4 + 0.6 * burst} opacity={0.16 + 0.12 * Math.sin(beat.t / 9 + i)} />;
            })
          : null}
      </Stage>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 150 }}>
        <Spoken beat="b7" words={[7, 11]} size={82} />
        <div style={{ fontSize: 228 }}>
          <Strike t={beat.t} at={strike} tone="white"><Spoken beat="b7" words={[11, 12]} size={228} style={{ marginTop: 4 }} tone="neutral" /></Strike>
        </div>
        <Spoken beat="b7" words={[12, 15]} size={82} style={{ marginTop: 54, minHeight: 84 }} />
        <div style={{ transform: `scale(${1 + 0.035 * flash(beat.t, slam, 18)})` }}><Spoken beat="b7" words={[15, 16]} size={268} style={{ marginTop: 4 }} /></div>
      </AbsoluteFill>
    </>
  );
};

const lessons = scatteredOrder(100, "works");

const MONTH = { x: 880, y: 232, pitch: 124, row: 146, w: 116, h: 138 };
const POST_DAY = 2;
/** Where the ticket for each week's post ends up. */
const ticketX = (week: number) => 238 + week * 86;

/** b8, first half: one post a week, for a month. */
const Month: React.FC<{ t: number; four: number; run: number }> = ({ t, four, run }) => {
  const gone = ramp(t, [run - 4, run + 8]);
  return (
    <g opacity={1 - gone}>
      {["M", "T", "W", "T", "F", "S", "S"].map((day, i) => (
        <text key={i} x={MONTH.x + i * MONTH.pitch + MONTH.w / 2} y={MONTH.y - 26} textAnchor="middle" fontFamily={font.mono} fontWeight={650} fontSize={34} fill={color.muted}>{day}</text>
      ))}
      {times(28, (i) => {
        const [week, day] = [Math.floor(i / 7), i % 7];
        const x = MONTH.x + day * MONTH.pitch;
        const y = MONTH.y + week * MONTH.row;
        const posted = day === POST_DAY && t >= 3 + week * 5;
        const pop = enter(t, -10 + i * 0.35, "snappy");
        return (
          <g key={i} transform={`translate(${x + MONTH.w / 2},${y + MONTH.h / 2}) scale(${pop})`}>
            <rect x={-MONTH.w / 2} y={-MONTH.h / 2} width={MONTH.w} height={MONTH.h} rx={12} fill={posted ? color.humanDeep : color.panel} stroke={posted ? color.human : color.line} strokeWidth={posted ? 5 : 3} />
            {posted ? null : <text y={12} textAnchor="middle" fontFamily={font.mono} fontWeight={600} fontSize={36} fill={color.faint}>{i + 1}</text>}
          </g>
        );
      })}
      {times(4, (week) => {
        const land = enter(t, 3 + week * 5, "bouncy");
        const fly = ramp(t, [four - 9 + week * 5, four + 4 + week * 5], [0, 1], ease.inOut);
        if (t < 3 + week * 5 || fly >= 1) return null;
        const home = { x: MONTH.x + POST_DAY * MONTH.pitch + MONTH.w / 2, y: MONTH.y + week * MONTH.row + MONTH.h / 2 };
        return (
          <g key={week} transform={`translate(${lerp(home.x, ticketX(week), fly)},${lerp(home.y, 474, fly) - Math.sin(fly * Math.PI) * 70}) scale(${land * lerp(1, 0.55, fly)})`}>
            <MiniPost x={0} y={0} w={86} h={112} tone="human" />
          </g>
        );
      })}
    </g>
  );
};

/** b8: four auditions against a hundred, drawn to true count. */
const Tickets: React.FC = () => {
  const beat = useBeat("b8");
  const four = beat.at("4") - 4;
  const run = beat.at("Run") - 2;
  const hundred = ramp(beat.t, [run, beat.at("100") + 6], [0, 1], ease.linear);
  const learn = beat.at("teaches");
  return (
    <>
      {times(4, (i) => <Sfx key={i} name="click" at={beat.from + 3 + i * 5} volume={1} />)}
      {times(4, (i) => <Sfx key={i} name="pop" at={beat.from + four + 3 + i * 5} volume={1.2} />)}
      {times(7, (i) => <Sfx key={i} name="click" at={beat.from + run + 4 + i * 8} volume={0.7} />)}
      <Sfx name="impact" at={beat.from + beat.at("100")} volume={0.6} />
      <Sfx name="chime" at={beat.from + beat.at("works") - 6} volume={0.8} />
      <At x={466} y={302} w={540}>
        <Label size={34}>Posting once a week</Label>
        <div style={{ ...headline, fontSize: 216, letterSpacing: "-0.05em", color: color.human, opacity: ramp(beat.t, [four, four + 6]) }}>4</div>
      </At>
      <At x={1310} y={302} w={860} opacity={ramp(beat.t, [run - 4, run + 6])}>
        <Label size={34}>Running the machine</Label>
        <div style={{ ...headline, fontSize: 216, letterSpacing: "-0.05em", color: color.machine }}><Count value={100} progress={hundred} /></div>
      </At>
      <Stage>
        <Month t={beat.t} four={four} run={run} />
        {times(4, (i) => <Ticket key={i} x={ticketX(i)} y={474} w={76} h={34} tone="human" scale={enter(beat.t, four + 2 + i * 5, "bouncy")} />)}
        {times(100, (i) => {
          const wave = clamp01((beat.t - learn - lessons[i]! * 0.16) / 6);
          const works = lessons[i]! < 9 ? enter(beat.t, beat.at("works") - 8 + lessons[i]! * 1.5, "bouncy") : 0;
          return (
            <Ticket key={i} x={918 + (i % 10) * 86} y={474 + Math.floor(i / 10) * 40.5} w={76} h={33} works={works} opacity={1 - 0.45 * wave * (1 - Math.min(1, works))} scale={clamp01(hundred * 104 - i)} />
          );
        })}
      </Stage>
      <At x={466} y={658} w={540} opacity={ramp(beat.t, [beat.at("auditions") - 4, beat.at("auditions") + 6])}>
        <div style={{ ...headline, fontSize: 60, lineHeight: 1.12 }}>auditions<br />a month</div>
        <div style={{ fontFamily: font.sans, fontWeight: 550, fontSize: 31, lineHeight: 1.35, color: color.muted, marginTop: 26, opacity: ramp(beat.t, [beat.at("100"), beat.at("100") + 12]) }}>
          Example: 10 ideas,<br />10 posts from each
        </div>
      </At>
    </>
  );
};

/** b9: one advantage, then everybody has it. */
const SameMachine: React.FC = () => {
  const beat = useBeat("b9");
  const steps = [beat.at("competitors") - 2, beat.at("same") - 3, beat.at("machine") - 1];
  const zoom = steps.reduce((scale, at, i) => lerp(scale, [0.42, 0.24, 0.155][i]!, enter(beat.t, at, "smooth")), 1);
  const lost = beat.t >= steps[1]!;
  const pitch = { x: 1010, y: 690 };
  // Only as many as fit on screen at this zoom.
  const columns = zoom > 0.98 ? 0 : Math.ceil(1000 / (pitch.x * zoom));
  const rows = zoom > 0.98 ? 0 : Math.ceil(620 / (pitch.y * zoom));
  return (
    <>
      <Sfx name="chime" at={beat.from + beat.at("advantage")} volume={0.6} />
      {steps.map((at, i) => <Sfx key={at} name="impact" at={beat.from + at + 2} volume={0.55 + i * 0.25} />)}
      <Stage>
        <defs>
          <g id="machine-copy"><Machine x={0} y={0} turn={beat.t * 5 + 40} /></g>
        </defs>
        <g transform={`translate(960,${lerp(560, 480, 1 - zoom)}) scale(${zoom})`}>
          {times(rows * 2 + 1, (row) =>
            times(columns * 2 + 1, (column) => (
              <use key={`${column - columns},${row - rows}`} href="#machine-copy" x={(column - columns) * pitch.x} y={(row - rows) * pitch.y} />
            )),
          )}
        </g>
      </Stage>
      <AbsoluteFill style={{ background: `radial-gradient(52% 36% at 50% ${lost ? 45 : 20}%, ${color.bg}F5 30%, ${color.bg}B0 66%, transparent)`, opacity: ramp(beat.t, [steps[0]!, steps[0]! + 12]) }} />
      <At x={960} y={lost ? 486 : 210}>
        <div style={{ ...headline, fontSize: lost ? 170 : 110, whiteSpace: "nowrap", opacity: ramp(beat.t, [beat.at("advantage") - 4, beat.at("advantage") + 2]), transform: `scale(${lost ? lerp(1.4, 1, enter(beat.t, steps[1]!, "slam")) : lerp(1.3, 1, enter(beat.t, beat.at("advantage") - 4, "slam"))})` }}>
          {lost ? <>Advantage: <span style={{ color: color.machine }}>nobody</span></> : <>Advantage: <span style={{ color: color.human }}>you</span></>}
        </div>
      </At>
    </>
  );
};

const CUTS = [
  { slices: 1, each: "24 h" },
  { slices: 4, each: "6 h" },
  { slices: 16, each: "1 h 30 min" },
  { slices: 64, each: "22.5 min" },
  { slices: 256, each: "5.6 min" },
] as const;

const passersBy = crowd(24, "fixed day");

/** b10: the day stays the same length however many pieces it is cut into. */
const FixedDay: React.FC = () => {
  const beat = useBeat("b10");
  const cues = [beat.at("posts") - 2, beat.at("multiply"), beat.at("multiply") + 16, beat.at("multiply") + 32];
  const stage = cues.filter((at) => beat.t >= at).length;
  const cut = CUTS[stage]!;
  const latest = stage > 0 ? cues[stage - 1]! : 0;
  // The street with people on it first. It moves up once there are numbers to show.
  const up = enter(beat.t, cues[0]! - 12, "smooth");
  const bar = { x: 210, y: lerp(590, 344, up), w: 1500, h: 196 };
  // Something pulls at the ends, and the day snaps back to the length it was.
  const pull = ramp(beat.t, [beat.at("get") - 8, beat.at("longer") + 4], [0, 1], ease.inOut);
  const snap = beat.at("longer") + 4;
  const stretch = beat.t < snap ? pull * 0.055 : 0.055 * Math.exp(-(beat.t - snap) / 7) * Math.cos((beat.t - snap) / 2.6);
  const hours = ramp(beat.t, [beat.at("24") - 2, beat.at("hours") + 16], [0, 24], ease.linear);
  const fixed = flash(beat.t, beat.at("doesn't"), 30);
  const less = beat.at("little") - 2;
  const lift = enter(beat.t, less, "smooth");
  const gap = [0, 10, 6, 4, 2][stage]!;
  const each = bar.w / cut.slices;
  return (
    <>
      <Sfx name="riser" at={beat.from + snap - 62} volume={0.6} />
      <Sfx name="impact" at={beat.from + snap} volume={0.5} />
      {cues.map((at, i) => <Sfx key={at} name="click" at={beat.from + at} volume={1.4 + i * 0.3} />)}
      <Sfx name="impact" at={beat.from + beat.at("doesn't")} volume={0.45} />
      <Sfx name="pop" at={beat.from + less} volume={1.5} />
      <Stage>
        <clipPath id="street-ends"><rect x={bar.x} y={0} width={bar.w} height={1080} /></clipPath>
        <g transform={`translate(960,0) scale(${1 + stretch},1) translate(-960,0)`}>
          {times(cut.slices, (i) => {
            const pop = clamp01((beat.t - latest) / 8);
            return (
              <rect
                key={`${stage}-${i}`}
                x={bar.x + i * each + gap / 2}
                y={bar.y + (stage ? (1 - ease.out(pop)) * (i % 2 ? -26 : 26) : 0)}
                width={Math.max(1.5, each - gap)}
                height={bar.h}
                rx={Math.min(16, each * 0.2)}
                fill={i % 2 && stage ? "#1C8FC4" : color.machine}
                opacity={stage === 4 && lift > 0 && i !== 128 ? 1 - 0.62 * lift : 1}
              />
            );
          })}
          {stage === 0
            ? times(24, (i) => (
                <g key={i} opacity={i < hours ? 1 : 0}>
                  <path d={`M${bar.x + (i + 1) * (bar.w / 24)} ${bar.y}V${bar.y + bar.h}`} stroke={color.bg} strokeWidth={i === 23 ? 0 : 3} opacity={0.45} />
                  <text x={bar.x + (i + 0.5) * (bar.w / 24)} y={bar.y + bar.h - 42} textAnchor="middle" fontFamily={font.mono} fontWeight={700} fontSize={32} fill={color.bg}>{i + 1}</text>
                </g>
              ))
            : null}
          {up < 1 ? (
            <g clipPath="url(#street-ends)" opacity={1 - clamp01(up * 1.6)}>
              <Stampede people={passersBy} travel={beat.t * 5.5} phase={beat.t * 0.24} pose="walk" ground={[bar.y + 10, bar.y + 74]} height={[190, 262]} />
            </g>
          ) : null}
          {/* The ruler sits under the street, and above the bar once it has moved up. */}
          {[{ y: bar.y + bar.h + 34, opacity: 1 - clamp01(up * 3) }, { y: bar.y - 40, opacity: clamp01(up * 3 - 2) }].map(({ y, opacity }, i) => (
            <path key={i} d={`M${bar.x + 3} ${y - 18}V${y + 18}M${bar.x + bar.w - 3} ${y - 18}V${y + 18}M${bar.x + 3} ${y}H${bar.x + bar.w - 3}`} stroke={fixed > 0.05 ? color.text : color.muted} strokeWidth={5 + fixed * 5} opacity={opacity} />
          ))}
        </g>
      </Stage>
      <At x={960} y={222} scale={1 + 0.12 * fixed}>
        <div style={{ ...headline, fontSize: 78, whiteSpace: "nowrap" }}>{beat.t < beat.at("24") - 4 ? "The street" : stage > 0 && beat.t > beat.at("doesn't") - 4 ? "Still 24 hours" : "24 hours of attention"}</div>
      </At>
      {stage > 0 ? (
        <>
          <At x={560} y={712}>
            <div style={{ textAlign: "center" }}>
              <div style={{ ...headline, fontSize: 176, letterSpacing: "-0.05em", transform: `scale(${1 + 0.14 * flash(beat.t, latest, 10)})` }}>{cut.slices}</div>
              <div style={{ ...headline, fontSize: 50, color: color.muted, marginTop: 6 }}>posts share it</div>
            </div>
          </At>
          <At x={1330} y={712} scale={1 + 0.08 * lift}>
            <div style={{ textAlign: "center", whiteSpace: "nowrap" }}>
              <div style={{ ...headline, fontSize: 176, letterSpacing: "-0.05em", wordSpacing: "0.07em", color: lift > 0.3 ? color.text : color.machine, transform: `scale(${1 - 0.1 * flash(beat.t, latest, 10)})` }}>{cut.each}</div>
              <div style={{ ...headline, fontSize: 50, color: color.muted, marginTop: 6 }}>for each one</div>
            </div>
          </At>
        </>
      ) : null}
    </>
  );
};

/** One-point perspective floor. `slide` moves it sideways under the runner. */
const Chessboard: React.FC<{ slide: number }> = ({ slide }) => {
  const horizon = 520;
  const cell = 300;
  const project = (x: number, z: number) => {
    const k = 760 / z;
    return `${(960 + (x - 960) * k).toFixed(1)},${(horizon + 330 * k).toFixed(1)}`;
  };
  const shift = slide % (cell * 2);
  return (
    <g>
      {times(9, (row) =>
        times(30, (column) => {
          if ((row + column) % 2) return null;
          const [near, far] = [470 + row * cell, 470 + (row + 1) * cell];
          const x = (column - 14) * cell - shift;
          return (
            <polygon
              key={`${row}-${column}`}
              points={[project(x, near), project(x + cell, near), project(x + cell, far), project(x, far)].join(" ")}
              fill="#3A4A68"
              opacity={0.85 - row * 0.085}
            />
          );
        }),
      )}
    </g>
  );
};

/** b11: running as hard as she can to stay exactly where she is. */
const RedQueen: React.FC = () => {
  const beat = useBeat("b11");
  const quote = beat.at("it") - 4;
  const phase = beat.t * 0.52;
  return (
    <>
      <Sfx name="impact" at={beat.from + beat.at("Red")} volume={0.5} />
      <Stage>
        <rect x={-400} y={520} width={WIDTH + 800} height={1000} fill="#0C1428" />
        <Chessboard slide={beat.t * 26 + 6000} />
        {times(7, (i) => {
          const x = ((between(`gust${i}`, 0, 2200) - beat.t * between(`gale${i}`, 30, 48)) % 2200 + 2200) % 2200;
          return <path key={i} d={`M${x} ${650 + i * 42}h${between(`len${i}`, 90, 230)}`} stroke={color.text} strokeWidth={5} strokeLinecap="round" opacity={0.14} />;
        })}
        <Figure x={520} y={858} h={420} pose="run" phase={phase} tint={color.text} />
        <Figure x={250} y={850} h={318} pose="run" phase={phase + 1.5} tint="#8EA0BB" />
      </Stage>
      <At x={596} y={424 - Math.abs(Math.cos(phase)) * 21} rotate={14} scale={enter(beat.t, beat.at("Red") - 3, "bouncy")}>
        <Crown size={112} color={color.human} fill={color.human} strokeWidth={1.6} />
      </At>
      <At x={1215} y={334} w={1110}>
        <Spoken beat="b11" words={beat.t < quote ? [4, 9] : [9, 23]} size={beat.t < quote ? 118 : 94} tone="human" align="left" />
      </At>
      <At x={1215} y={582} w={1110} opacity={ramp(beat.t, [2, 14])}>
        <Label size={34} style={{ textShadow: `0 0 18px ${color.bg}, 0 0 8px ${color.bg}` }} tone="white">Through the Looking-Glass</Label>
      </At>
    </>
  );
};

const LANES = [
  { y: 352, h: 176, runners: 9 },
  { y: 574, h: 206, runners: 8 },
  { y: 818, h: 236, runners: 7 },
];

/** b12: everybody runs, the belt runs the other way, and nobody arrives. */
const Treadmill: React.FC = () => {
  const beat = useBeat("b12");
  const stop = beat.at("stop");
  const faster = beat.at("speeds") - 8;
  const rush = Math.max(0, beat.t - faster);
  const travel = (beat.t + 30) * 15 + rush ** 1.7 * 0.9;
  const phase = beat.t * 0.44 + rush ** 1.5 * 0.05;
  const stoppedAt = (stop + 30) * 15;
  const carried = Math.max(0, travel - stoppedAt);
  return (
    <>
      <Sfx name="whoosh" at={beat.from + stop + 2} volume={1.1} />
      <Sfx name="riser" at={beat.from + faster - 30} volume={0.8} />
      <Stage>
        {LANES.map(({ y, h, runners }, lane) => (
          <g key={lane}>
            {times(runners, (i) => {
              const quitter = lane === 1 && i === 4;
              const spot = 150 + ((i + 0.5) * (1700 / runners)) + between(`spot${lane}${i}`, -42, 42);
              // Everyone gains and loses a little ground, and ends up nowhere.
              const x = spot + Math.sin(beat.t / between(`sway${lane}${i}`, 17, 31) + i * 2) * 22 - (quitter ? carried : 0);
              const still = quitter && beat.t > stop;
              if (x < -200 || (lane === 0 && spot < 760)) return null;
              return (
                <Figure key={i} x={x} y={y} h={h} pose={still ? "stand" : "run"} phase={phase * between(`pace${lane}${i}`, 0.92, 1.1) + i * 1.9} tint={quitter ? color.human : shadeOf(between(`tone${lane}${i}`, 0.3, 1))} />
              );
            })}
            <Conveyor x={-300} y={y + 2} w={WIDTH + 600} h={46} travel={-travel} />
          </g>
        ))}
      </Stage>
    </>
  );
};

export const MachineScene: React.FC = () => {
  const [b1, b2, b3, b4, b5, b6, b7, b9, b10, b11, b12] = [
    useBeat("b1"), useBeat("b2"), useBeat("b3"), useBeat("b4"), useBeat("b5"), useBeat("b6"),
    useBeat("b7"), useBeat("b9"), useBeat("b10"), useBeat("b11"), useBeat("b12"),
  ];
  const say = b2.at("Say") - 6;
  return (
    <>
      <CameraRig
        background={<Background tone="machine" second="neutral" />}
        moves={[
          { at: b1.from + b1.at("build") - 10, zoom: 1.04, over: 60 },
          { at: b2.from - 6, zoom: 1, feel: "punch" },
          { at: b2.from + b2.at("goes") - 6, zoom: 1.07, x: 900, y: 500, over: 22 },
          { at: b2.from + say, zoom: 1, x: 960, y: 540, feel: "punch" },
          { at: b2.from + b2.at("flat"), zoom: 1.04, feel: "punch" },
          { at: b3.from - 6, zoom: 1, x: 960, feel: "punch" },
          { at: b4.from, zoom: 1.16, x: 640, y: 500, over: 2 },
          { at: b4.from + b4.at("into") - 6, zoom: 1, x: 960, y: 540, over: 30 },
          { at: b5.from + b5.at("fast") - 8, zoom: 1.04, feel: "punch" },
          { at: b6.from - 4, zoom: 1.2, y: 480, over: 2 },
          { at: b6.from + b6.at("bigger") - 10, zoom: 1.08, over: 24 },
          { at: b6.from + b6.at("bigger", 2) - 10, zoom: 1, y: 540, over: 24 },
          { at: b6.from + b6.at("If", 2) - 6, zoom: 1.2, y: 480, feel: "punch" },
          { at: b7.from - 6, zoom: 1, y: 540, feel: "punch" },
          { at: b7.from + b7.at("attempts") - 2, zoom: 1.03, feel: "punch" },
          { at: b9.from - 6, zoom: 1, feel: "punch" },
          { at: b12.from + b12.at("speeds") - 6, zoom: 1.06, over: 50 },
        ]}
        hits={[
          { at: b2.from + b2.at("in") + 2, size: 12 },
          { at: b7.from + b7.at("attempts"), size: 22 },
          { at: b9.from + b9.at("same"), size: 14 },
          { at: b9.from + b9.at("machine") + 1, size: 18 },
          { at: b10.from + b10.at("longer") + 4, size: 10 },
        ]}
      >
        <Shot from="b1" to="b2" enter="fade" exit="left"><Blueprint /></Shot>
        {b2.t < say + 6 ? <Shot from="b2" to="b3" enter="right" whoosh><IdeaIn /></Shot> : null}
        {b2.t >= say ? <Shot from="b2" to="b3" shift={say + 7} enter="zoom" exit="left"><Prompt /></Shot> : null}
        <Shot from="b3" to="b4" enter="right" exit="zoom"><AssemblyLine /></Shot>
        <Shot from="b4" to="b5" enter="zoom" exit="up"><FanOut /></Shot>
        <Shot from="b5" to="b6" enter="up" exit="zoom" whoosh><Edited /></Shot>
        <Shot from="b6" to="b7" enter="zoom" exit="fade"><Audition /></Shot>
        <Shot from="b7" to="b8" enter="cut" exit="zoom"><Attempts /></Shot>
        <Shot from="b8" to="b9" enter="zoom" exit="left"><Tickets /></Shot>
        <Shot from="b9" to="b10" enter="right" exit="down"><SameMachine /></Shot>
        <Shot from="b10" to="b11" enter="down" exit="left" whoosh><FixedDay /></Shot>
        <Shot from="b11" to="b12" enter="right" exit="zoom" whoosh><RedQueen /></Shot>
        <Shot from="b12" enter="zoom"><Treadmill /></Shot>
      </CameraRig>
      <ChapterCard scene="machine" />
      <ChapterTag scene="machine" />
      <LowerThird title="The audition" from={b6.from + b6.at("audition") - 4} to={b6.from + b6.at("If", 2) - 8} bottom={870} />
      <LowerThird title="The Red Queen effect" detail="Running to stay in place" from={b12.from + b12.at("running") - 4} to={b12.from + b12.length - 6} bottom={832} />
      <SourceTag id="adobe" from={b5.from + b5.at("half") - 4} to={b6.from - 6} />
      <SourceTag id="instagram" from={b6.from + b6.at("Instagram")} to={b7.from - 6} />
      <SourceTag id="carroll" from={b11.from + b11.at("Red")} to={b12.from - 6} />
    </>
  );
};
