import {
  Ban,
  Captions as CaptionsIcon,
  Crop,
  Pin,
  Scaling,
  Scissors,
  Search,
  Trophy,
  UserMinus,
  VolumeX,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import { AbsoluteFill } from "remotion";
import { Baker, Loaf } from "../components/art/Baker";
import { Figure } from "../components/art/Figure";
import { MiniPost } from "../components/art/Post";
import { GLASS, Shop } from "../components/art/Shop";
import { WindowFrame } from "../components/art/WindowFrame";
import { Background } from "../components/Background";
import { CameraRig } from "../components/CameraRig";
import { ChapterCard, ChapterTag } from "../components/Chapter";
import { useBeat } from "../components/clock";
import { DotGrid, scatteredOrder } from "../components/diagram/DotGrid";
import { FlowEdge } from "../components/diagram/Flow";
import { headline, Label, Slam } from "../components/Kinetic";
import { SourceTag } from "../components/Labels";
import { Marked } from "../components/Marked";
import { between, clamp01, ease, enter, flash, lerp, ramp, times } from "../components/motion";
import { Sfx } from "../components/Sfx";
import { Shot } from "../components/Shot";
import { At, Count, Cursor, IconTile, Panel, Phone, Pop, Stage, Stamp, Typed } from "../components/ui";
import { color, font, WIDTH } from "../theme";

const Ground: React.FC<{ y: number }> = ({ y }) => (
  <>
    <rect x={-500} y={y} width={WIDTH + 1000} height={800} fill="#0B1326" />
    <rect x={-500} y={y} width={WIDTH + 1000} height={26} fill="#22304D" />
  </>
);

/** c1, first line: a window propped up on a stick, with a trophy for bait. */
const TrapSet: React.FC = () => {
  const beat = useBeat("c1");
  const lift = enter(beat.t, -4, "smooth");
  const bait = beat.at("trap") - 4;
  const tilt = 27 * lift;
  const corner = { x: 640 + 640 * Math.cos((tilt * Math.PI) / 180), y: 800 - 640 * Math.sin((tilt * Math.PI) / 180) };
  return (
    <>
      <Sfx name="click" at={beat.from + 10} volume={1.6} />
      <Sfx name="chime" at={beat.from + bait} volume={0.6} />
      <Stage>
        <Ground y={800} />
        <path d={`M${corner.x + 34} 802L${corner.x - 6} ${corner.y + 6}`} stroke="#C7D2E2" strokeWidth={16} strokeLinecap="round" opacity={ramp(beat.t, [4, 12])} />
        <g transform={`rotate(${-tilt},640,800)`}><WindowFrame x={960} y={560} w={640} h={480} frameTone="machine" /></g>
        <g transform={`translate(1016,716) scale(${enter(beat.t, bait, "bouncy")})`}>
          <circle r={112} fill={color.text} opacity={0.08} />
          <Trophy x={-72} y={-72} size={144} color={color.text} strokeWidth={1.8} />
        </g>
      </Stage>
    </>
  );
};

const RANKING = [
  { name: "@tips4days", posts: 240 },
  { name: "@daily.dan", posts: 180 },
  { name: "@growth.guru", posts: 120 },
  { name: "@baker", posts: 8 },
];

/** c1, second line: the leaderboard everybody believes in. */
const Leaderboard: React.FC = () => {
  const beat = useBeat("c1");
  const count = ramp(beat.t, [beat.at("whoever"), beat.at("most") + 8], [0, 1], ease.out);
  const win = beat.at("wins") - 3;
  const stamp = win + 11;
  return (
    <>
      <Sfx name="pop" at={beat.from + win} volume={1.6} />
      <Sfx name="impact" at={beat.from + stamp + 2} volume={1.3} />
      <At x={960} y={478} w={1400} h={680}>
        <Panel style={{ padding: "44px 60px" }}>
          <div style={{ ...headline, fontSize: 62 }}>Most posts wins</div>
          {RANKING.map(({ name, posts }, i) => (
            <div key={name} style={{ display: "grid", gridTemplateColumns: "70px 350px 1fr", alignItems: "center", height: 118, borderTop: `2px solid ${color.line}`, marginTop: i ? 0 : 30, fontFamily: font.sans, fontWeight: 750, fontSize: 43, color: i === 0 ? color.text : color.muted }}>
              <span style={{ fontFamily: font.mono }}>{i + 1}</span>
              <span>{name}</span>
              <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
                <div style={{ width: 8 + 540 * (posts / 240) * count, height: 54, borderRadius: 12, background: i === 0 ? color.machine : name === "@baker" ? color.human : color.machineDim }} />
                <Count value={posts} progress={count} />
                {i === 0 ? <Trophy size={58} color={color.text} strokeWidth={2.2} style={{ transform: `scale(${enter(beat.t, win, "bouncy")})` }} /> : null}
              </div>
            </div>
          ))}
        </Panel>
      </At>
      <At x={960} y={500} opacity={beat.t >= stamp ? 1 : 0}><Stamp t={beat.t} at={stamp} size={290}>MYTH</Stamp></At>
    </>
  );
};

const COLUMNS = 8;
const ROWS = 5;
const CLUSTER = { w: 1580, h: 820 };
const SHAPE = 51;

type Story = { wobble: { size: number; turn: number }[]; dx: number; dy: number; shade: string };

const STORIES: Story[] = times(COLUMNS * ROWS, (i) => ({
  wobble: times(5, (k) => ({ size: between(`size${i}-${k}`, 0.02, 0.3 / (1 + k * 0.45)), turn: between(`turn${i}-${k}`, 0, Math.PI * 2) })),
  dx: between(`dx${i}`, -34, 34),
  dy: between(`dy${i}`, -20, 20),
  shade: ["#B8740A", "#D98A12", "#C98B2D", "#A9680A", "#E0A143"][i % 5]!,
}));

/** From a shape of its own to the one everybody ends up with. */
const outline = (story: Story, sameness: number): string => {
  const points = times(44, (p) => {
    const angle = (p / 44) * Math.PI * 2;
    const own = story.wobble.reduce((r, { size, turn }, k) => r + size * Math.cos((k + 2) * angle + turn), 1);
    const same = 0.94 / (Math.abs(Math.cos(angle)) ** 5 + Math.abs(Math.sin(angle)) ** 5) ** 0.2;
    const r = SHAPE * lerp(own, same, sameness);
    return `${(Math.cos(angle) * r).toFixed(1)} ${(Math.sin(angle) * r).toFixed(1)}`;
  });
  return `M${points.join("L")}Z`;
};

const seat = (i: number) => ({ x: ((i % COLUMNS) - (COLUMNS - 1) / 2) * 180, y: (Math.floor(i / COLUMNS) - (ROWS - 1) / 2) * 134 });

/** c2 and c3: forty different stories become one story, then so does everything. */
const Experiment: React.FC = () => {
  const before = useBeat("c2");
  const after = useBeat("c3");
  const ideas = before.at("ideas");
  const better = before.at("One", 2);
  const alike = before.at("alike") - 14;
  const pull = ramp(after.t, [after.at("run") - 4, after.at("internet") + 8], [0, 1], ease.inOut);
  const drift = Math.max(0, after.t - after.at("internet")) * 0.0055;
  const zoom = Math.exp(lerp(0, Math.log(0.085), pull) - drift);
  const daily = after.at("every") - 4;
  const day = Math.max(1, Math.round(ramp(after.t, [daily, daily + 38], [1, 365], ease.in)));
  return (
    <>
      <Sfx name="chime" at={before.from + ideas} volume={0.5} />
      {times(6, (i) => <Sfx key={i} name="pop" at={before.from + better + 6 + i * 7} volume={0.8} />)}
      <Sfx name="whoosh" at={before.from + alike} volume={0.9} />
      <Sfx name="impact" at={before.from + before.at("alike") + 2} volume={0.6} />
      <Sfx name="riser" at={after.from + after.at("run") - 4} volume={0.7} />
      <Stage>
        {after.t < after.at("run") - 5 ? (
          <g transform="translate(960,494)">
            {STORIES.map((story, i) => {
              const land = enter(before.t, -5 + i * 0.7, "bouncy");
              const idea = clamp01((before.t - ideas - i * 0.55) / 10);
              const good = clamp01((before.t - better - i * 1.15) / 9);
              const same = ramp(before.t, [alike + (i % 5), alike + 20 + (i % 5)], [0, 1], ease.inOut);
              const { x, y } = seat(i);
              const sway = Math.sin(before.t / 23 + i * 1.4) * (1 - same);
              return (
                <g key={i} transform={`translate(${x + story.dx * (1 - same) + sway * 5},${y + story.dy * (1 - same)}) rotate(${sway * 9}) scale(${land * (lerp(0.8, 1, good) + 0.22 * Math.sin(Math.PI * good))})`}>
                  <path d={outline(story, same)} fill={story.shade} />
                  <path d={outline(story, same)} fill="#FFC24D" opacity={good * (1 - same)} />
                  <path d={outline(story, same)} fill={color.machine} opacity={same} />
                  <circle r={13} fill={same > 0.5 ? color.bg : color.machine} stroke={color.bg} strokeWidth={5} opacity={idea * (1 - same)} />
                </g>
              );
            })}
          </g>
        ) : (
          <>
            <defs>
              <pattern id="cluster" patternUnits="userSpaceOnUse" x={-CLUSTER.w / 2} y={-CLUSTER.h / 2} width={CLUSTER.w} height={CLUSTER.h}>
                <g transform={`translate(${CLUSTER.w / 2},${CLUSTER.h / 2})`}>
                  {STORIES.map((story, i) => (
                    <path key={i} d={outline(story, 1)} transform={`translate(${seat(i).x},${seat(i).y})`} fill={color.machine} />
                  ))}
                </g>
              </pattern>
            </defs>
            <g transform={`translate(960,494) scale(${zoom})`}>
              <rect x={-1300 / zoom} y={-900 / zoom} width={2600 / zoom} height={1800 / zoom} fill="url(#cluster)" />
            </g>
          </>
        )}
      </Stage>
      {after.t >= daily ? (
        <>
          <AbsoluteFill style={{ background: `radial-gradient(40% 34% at 50% 45%, ${color.bg}F7 35%, ${color.bg}B8 68%, transparent)`, opacity: ramp(after.t, [daily, daily + 6]) }} />
          <At x={960} y={484}><div style={{ ...headline, fontSize: 236, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", transform: `scale(${1.35 - 0.35 * enter(after.t, daily, "slam")})` }}>Day {day}</div></At>
        </>
      ) : null}
    </>
  );
};

const slopOrder = scatteredOrder(500, "kapwing");

/** c4: five hundred videos, one cell each, exactly 294 of them lit. */
const FirstFiveHundred: React.FC = () => {
  const beat = useBeat("c4");
  const open = beat.at("opened") - 4;
  const grid = beat.at("294") - 9;
  const lit = ramp(beat.t, [beat.at("294") - 4, beat.at("500") + 24], [0, 1], ease.inOut);
  if (beat.t < grid) {
    const out = ramp(beat.t, [grid - 8, grid], [0, 1], ease.in);
    return (
      <>
        <Sfx name="pop" at={beat.from + open} volume={1.4} />
        <Sfx name="click" at={beat.from + beat.at("TikTok")} volume={1.4} />
        <At x={700} y={478} rotate={-3} scale={lerp(0.7, 1, enter(beat.t, -4, "snappy")) * (1 - out * 0.3)} opacity={1 - out}>
          <Phone w={384} h={700} tone="machine">
            <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 128, fontFamily: font.sans }}>
              <svg width={170} height={170} viewBox="-85 -85 170 170">
                <circle r={81} fill={color.panel} stroke={color.line} strokeWidth={5} strokeDasharray="12 11" />
                <circle cy={-16} r={27} fill={color.line} /><path d="M-48 58Q-48 22 0 22Q48 22 48 58Z" fill={color.line} />
              </svg>
              <div style={{ fontWeight: 800, fontSize: 42, color: color.text, marginTop: 24 }}>New account</div>
              {["Following", "Likes", "History"].map((row) => (
                <div key={row} style={{ width: 268, display: "flex", justifyContent: "space-between", fontWeight: 650, fontSize: 34, color: color.muted, marginTop: 24 }}><span>{row}</span><span style={{ color: color.text }}>0</span></div>
              ))}
            </div>
          </Phone>
        </At>
        <At x={1370} y={478} w={780} opacity={ramp(beat.t, [open, open + 8]) * (1 - out)}>
          <div style={{ ...headline, fontSize: 118, whiteSpace: "nowrap" }}>Brand-new.<br />No history.</div>
          <div style={{ ...headline, fontSize: 60, color: color.machine, marginTop: 30, opacity: ramp(beat.t, [beat.at("account") - 6, beat.at("account") + 3]) }}>What does it get shown?</div>
        </At>
      </>
    );
  }
  return (
    <>
      {times(9, (i) => <Sfx key={i} name="click" at={beat.from + beat.at("294") + i * 6} volume={0.65} />)}
      <Sfx name="impact" at={beat.from + beat.at("slop")} volume={0.7} />
      <At x={960} y={250} w={1500}>
        <div style={{ display: "flex", alignItems: "center", gap: 44 }}>
          <div style={{ ...headline, fontSize: 232, letterSpacing: "-0.06em", color: color.machine, minWidth: 420 }}><Count value={294} progress={lit} /></div>
          <div style={{ ...headline, fontSize: 72, lineHeight: 1.1 }}>of the first 500 videos<br /><span style={{ opacity: lerp(0.35, 1, ramp(beat.t, [beat.at("AI") - 4, beat.at("slop") + 4])) }}>were AI slop</span></div>
        </div>
      </At>
      <Stage><DotGrid x={960} y={602} count={500} columns={50} gap={30} radius={11.5} lit={294} progress={lit} rank={slopOrder} shape="tall" appear={ramp(beat.t, [grid - 2, grid + 9], [0, 1], ease.out)} /></Stage>
      <At x={960} y={860} w={1500}><Label size={28}>1 cell = 1 video</Label></At>
    </>
  );
};

const GALAXY = times(120, (i) => ({
  angle: i * 2.39996,
  reach: between(`reach${i}`, 260, 2300),
  z: between(`z${i}`, 0, 1),
  tilt: between(`tilt${i}`, -14, 14),
}));

/** c5: the same post, in every direction, for ever. */
const Universe: React.FC = () => {
  const beat = useBeat("c5");
  const quote = beat.at("Mark") - 4;
  const speed = beat.t * 0.0034 + Math.max(0, beat.t - beat.at("expect")) ** 1.6 * 0.000035;
  const said = (word: string) => ramp(beat.t, [beat.at(word) - 3, beat.at(word) + 5], [0.16, 1]);
  return (
    <>
      <Sfx name="riser" at={beat.from + beat.at("infinite") - 64} />
      <Sfx name="chime" at={beat.from + beat.at("infinite")} volume={0.6} />
      <Stage>
        {GALAXY.map((star) => ({ ...star, depth: 1 - ((star.z + speed) % 1) }))
          .sort((a, b) => b.depth - a.depth)
          .map(({ angle, reach, depth, tilt }) => {
            const k = 0.24 / (depth + 0.07);
            const x = 960 + Math.cos(angle) * reach * k;
            const y = 484 + Math.sin(angle) * reach * 0.62 * k;
            if (x < -300 || x > WIDTH + 300 || y < -300 || y > 1400) return null;
            return <MiniPost key={angle} x={x} y={y} w={168 * k} h={186 * k} rotate={tilt} opacity={clamp01((1 - depth) * 4) * clamp01(depth * 9)} />;
          })}
      </Stage>
      {beat.t >= quote ? (
        <>
          <AbsoluteFill style={{ background: `radial-gradient(58% 48% at 50% 45%, ${color.bg}F5 40%, ${color.bg}C4 68%, transparent)`, opacity: ramp(beat.t, [quote, quote + 14]) }} />
          <At x={960} y={462} w={1420}>
            <div style={{ ...headline, fontSize: 104, lineHeight: 1.12 }}>
              <span style={{ opacity: said("expect") }}>“…a whole new and </span>
              <span style={{ opacity: said("nearly") }}>nearly </span>
              <span style={{ opacity: said("infinite"), color: color.machine }}>infinite universe </span>
              <span style={{ opacity: said("personalized") }}>of personalized </span>
              <span style={{ opacity: said("content") }}>content.”</span>
            </div>
            <Label size={36} tone="white" style={{ marginTop: 40, opacity: ramp(beat.t, [beat.at("Zuckerberg") - 4, beat.at("Zuckerberg") + 6]) }}>Mark Zuckerberg, to investors</Label>
          </At>
        </>
      ) : null}
    </>
  );
};

const EXITS: { word: string; icon: LucideIcon; label: string; x: number }[] = [
  { word: "blocked", icon: Ban, label: "Block", x: 520 },
  { word: "muted", icon: VolumeX, label: "Mute", x: 960 },
  { word: "unfollowed", icon: UserMinus, label: "Unfollow", x: 1400 },
];
/** Which five of the ten leave, and after which click. */
const LEAVING: Record<number, number> = { 1: 0, 6: 0, 3: 1, 8: 2, 4: 2 };

/** c6: ten people, and five of them have had enough. */
const Leavers: React.FC = () => {
  const beat = useBeat("c6");
  const half = beat.at("Half") - 4;
  const clicks = EXITS.map(({ word }) => beat.at(word));
  const step = clicks.filter((at) => beat.t >= at - 22).length;
  const target = EXITS[Math.max(0, step - 1)]!;
  const previous = EXITS[Math.max(0, step - 2)]!;
  const moveStart = clicks[Math.max(0, step - 1)]! - 22;
  const glide = step === 0 ? 0 : ramp(beat.t, [moveStart, moveStart + 18], [0, 1], ease.inOut);
  const origin = step <= 1 ? { x: 1700, y: 900 } : { x: previous.x + 90, y: 388 };
  const press = Math.max(0, ...clicks.map((at) => (beat.t >= at && beat.t < at + 14 ? (beat.t - at) / 14 : 0)));
  return (
    <>
      {clicks.map((at) => <Sfx key={at} name="click" at={beat.from + at} volume={2.2} />)}
      <At x={960} y={196} opacity={ramp(beat.t, [half, half + 6])}>
        <div style={{ ...headline, fontSize: 112, whiteSpace: "nowrap", transform: `scale(${1.3 - 0.3 * enter(beat.t, half, "slam")})` }}>Half of Gen Z</div>
      </At>
      {EXITS.map(({ word, icon: Glyph, label, x }, i) => {
        const done = beat.t >= clicks[i]!;
        const land = enter(beat.t, half + 12 + i * 5, "snappy");
        return (
          <At key={word} x={x} y={364} scale={lerp(0.7, 1, land) * (1 - 0.07 * flash(beat.t, clicks[i]!, 9))} opacity={clamp01(land * 1.4)}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 22, width: 390, height: 124, borderRadius: 62, boxSizing: "border-box", border: `4px solid ${done ? color.text : color.line}`, background: done ? color.text : color.panel, fontFamily: font.sans, fontWeight: 800, fontSize: 48, color: done ? color.bg : color.muted }}>
              <Glyph size={58} strokeWidth={2.4} />{label}
            </div>
          </At>
        );
      })}
      <Stage>
        {times(10, (i) => {
          const which = LEAVING[i];
          const leave = which === undefined ? Infinity : clicks[which]! + 6 + (i % 2) * 5;
          const gone = Math.max(0, beat.t - leave);
          const side = i < 5 ? -1 : 1;
          const x = 266 + i * 154 + side * gone * 13;
          if (x < -160 || x > WIDTH + 160) return null;
          return (
            <Figure key={i} x={x} y={836} h={300 * lerp(0.6, 1, enter(beat.t, -5 + i * 1.5, "bouncy"))} pose={gone > 0 ? "walk" : "stand"} phase={gone * 0.42} flip={gone > 0 && side < 0} tint={which !== undefined && beat.t >= half ? color.text : "#5C6F90"} prop={gone > 0 ? undefined : "phone"} propTint={color.machine} />
          );
        })}
      </Stage>
      {step > 0 ? <Cursor x={lerp(origin.x, target.x + 90, glide)} y={lerp(origin.y, 388, glide)} press={press} opacity={1 - ramp(beat.t, [clicks[2]! + 22, clicks[2]! + 30])} /> : null}
    </>
  );
};

/** c7, first half: the landlord's notice. */
const Notice: React.FC = () => {
  const beat = useBeat("c7");
  const ink = "#0F172A";
  return (
    <>
      <Sfx name="impact" at={beat.from + beat.at("landlords") - 3} volume={0.6} />
      <Sfx name="click" at={beat.from + beat.at("won't")} volume={1.3} />
      <Sfx name="click" at={beat.from + beat.at("feel")} volume={1.3} />
      <Pop beat={beat} at={beat.at("landlords")} x={960} y={484} w={1340} from="up" sfx={null} feel="slam" rotate={-1.4}>
        <div style={{ background: "#F4F7FB", borderRadius: 10, padding: "76px 84px 62px", color: ink, boxShadow: "0 40px 90px rgba(3,7,18,0.6)" }}>
          <div style={{ fontFamily: font.mono, fontWeight: 800, fontSize: 52 }}>Notice to all channels</div>
          <div style={{ borderTop: "5px dashed #94A3B8", margin: "30px 0 34px" }} />
          <div style={{ fontFamily: font.sans, fontWeight: 750, fontSize: 66, lineHeight: 1.36, letterSpacing: "-0.025em" }}>
            Channels where content <Marked t={beat.t} at={beat.at("feel") - 2} ink={ink}>feels interchangeable</Marked> from video to video are <Marked t={beat.t} at={beat.at("won't") - 2} tone="human" ink={ink}>not allowed to monetize.</Marked>
          </div>
        </div>
        <Pin size={96} color={color.human} fill={color.human} style={{ position: "absolute", left: "50%", top: -46, marginLeft: -48 }} />
      </Pop>
    </>
  );
};

const evicted = scatteredOrder(100, "evicted");

/** c7, second half: a hundred windows, and sixteen of them go dark. */
const Evictions: React.FC = () => {
  const beat = useBeat("c7");
  const first = beat.at("16") - 3;
  const last = beat.at("wiped") + 6;
  const off = (rank: number) => first + (rank / 15) * (last - first);
  const gone = Math.min(16, Math.max(0, Math.floor(((beat.t - first) / (last - first)) * 15) + 1));
  const subs = beat.at("35", 1) - 3;
  const vanish = beat.at("gone") - 2;
  const wiped = ramp(beat.t, [vanish, vanish + 16], [0, 1], ease.in);
  return (
    <>
      {times(16, (i) => <Sfx key={i} name="click" at={beat.from + off(i)} volume={1} />)}
      <Sfx name="impact" at={beat.from + subs + 2} volume={0.6} />
      <Sfx name="whoosh" at={beat.from + vanish} volume={1.2} />
      <Stage>
        {times(100, (i) => {
          const rank = evicted[i]!;
          const x = 236 + (i % 10) * 70;
          const y = 176 + Math.floor(i / 10) * 70;
          const dark = rank < 16 ? ramp(beat.t, [off(rank), off(rank) + 5]) : 0;
          const land = enter(beat.t, beat.at("by") - 14 + (i % 10) + Math.floor(i / 10), "snappy");
          return (
            <g key={i} transform={`translate(${x},${y}) scale(${land * (1 + 0.3 * Math.sin(Math.PI * dark))})`}>
              <rect x={-27} y={-27} width={54} height={54} rx={7} fill={dark > 0.5 ? color.bgDeep : color.machine} stroke={dark > 0.5 ? color.line : "#C9EEFF"} strokeWidth={4} />
              <path d="M0 -27V27M-27 0H27" stroke={dark > 0.5 ? color.line : color.bg} strokeWidth={5} opacity={0.8} />
            </g>
          );
        })}
      </Stage>
      <At x={1350} y={300} w={820} opacity={ramp(beat.t, [first - 4, first + 2])}>
        <div style={{ ...headline, fontSize: 220, letterSpacing: "-0.05em" }}>{gone}</div>
        <div style={{ ...headline, fontSize: 60, lineHeight: 1.12 }}>of the 100 biggest slop<br />channels, deleted or wiped</div>
      </At>
      <At x={1350} y={664} w={820} opacity={ramp(beat.t, [subs, subs + 4]) * (1 - 0.72 * wiped)} style={{ filter: wiped > 0 ? `blur(${wiped * 5}px)` : undefined }}>
        <div style={{ ...headline, fontSize: 160, letterSpacing: "-0.055em", transform: `translateX(${wiped * 60}px) scale(${1.3 - 0.3 * enter(beat.t, subs, "slam")})`, transformOrigin: "0 50%" }}>35 million</div>
        <div style={{ ...headline, fontSize: 60, transform: `translateX(${wiped * 90}px)` }}>subscribers</div>
      </At>
    </>
  );
};

const TOOLS: LucideIcon[] = [Search, WandSparkles, Scissors, CaptionsIcon, Crop];

/** The window nobody stands in: just posts, floor to ceiling. */
export const Stock: React.FC<{ shown?: number }> = ({ shown = 30 }) => (
  <>
    {times(30, (i) => {
      const land = clamp01(shown - i);
      return land > 0 ? <MiniPost key={i} x={26 + (i % 6) * 37} y={22 + Math.floor(i / 6) * 36 + (1 - land) * -40} w={32} h={33} opacity={land} /> : null;
    })}
  </>
);

const PAIR = { ground: 806, left: 520, right: 1400, scale: 1.5 };

/** c8: what is punished, what is not, and two bakers to tell them apart. */
const TheLine: React.FC = () => {
  const beat = useBeat("c8");
  const same = beat.at("sameness") - 3;
  const you = beat.at("You") - 6;
  const cross = beat.at("cross") - 4;
  const pair = beat.at("Picture") - 4;
  if (beat.t < you) {
    const out = ramp(beat.t, [you - 7, you], [1, 0], ease.in);
    return (
      <AbsoluteFill style={{ opacity: out }}>
        <Sfx name="impact" at={beat.from + same + 2} volume={1.1} />
        <Stage>
          {times(5, (i) => <MiniPost key={i} x={384 + i * 288} y={470} w={232} h={252} opacity={enter(beat.t, -5 + i * 2) * (1 - ramp(beat.t, [same, same + 5]) * 0.88)} />)}
          <g transform={`translate(${ramp(beat.t, [2, same - 4], [300, 1560], ease.inOut)},${470 + Math.sin(beat.t / 6) * 16})`} opacity={1 - ramp(beat.t, [same - 3, same + 3])}>
            <circle r={122} fill="#FFFFFF" fillOpacity={0.12} stroke={color.text} strokeWidth={16} />
            <path d="M88 88L168 168" stroke={color.text} strokeWidth={28} strokeLinecap="round" />
          </g>
        </Stage>
        {beat.t >= same
          ? times(7, (row) => (
              <div key={row} style={{ ...headline, position: "absolute", top: 34 + row * 146, left: -700 + (row % 2 ? 1 : -1) * (beat.t - same) * 3.2 - (row % 3) * 170, fontSize: 138, whiteSpace: "nowrap", color: color.machine, opacity: row === 3 ? 0 : 0.15 }}>
                {"sameness ".repeat(7)}
              </div>
            ))
          : null}
        <At x={960} y={540} opacity={beat.t >= same ? 1 : 0}><Slam t={beat.t} at={same} size={272}>Sameness</Slam></At>
      </AbsoluteFill>
    );
  }
  const apart = enter(beat.t, pair, "smooth");
  const drawn = ramp(beat.t, [cross, cross + 14], [0, 1], ease.out);
  return (
    <>
      {TOOLS.map((_, i) => <Sfx key={i} name="pop" at={beat.from + you + 4 + i * 6} volume={0.9} />)}
      <Sfx name="click" at={beat.from + cross} volume={1.6} />
      <Sfx name="whoosh" at={beat.from + pair} volume={1.1} />
      <Stage>
        <g opacity={1 - apart}>
          {times(12, (i) => <MiniPost key={i} x={1240 + (i % 4) * 158} y={252 + Math.floor(i / 4) * 198} w={132} h={146} opacity={0.3 * drawn} />)}
          <Figure x={ramp(beat.t, [you, cross + 12], [250, 720], ease.out)} y={806} h={360} pose={beat.t < cross + 12 ? "walk" : "stand"} phase={beat.t * 0.24} tint={color.human} />
        </g>
        <path d={`M960 ${lerp(130, 60, apart)}V${lerp(130, 1080, drawn * (0.68 + 0.32 * apart))}`} stroke={color.text} strokeWidth={8} strokeDasharray={apart > 0.5 ? undefined : "26 20"} opacity={drawn > 0 ? 1 : 0} />
      </Stage>
      <At x={1478} y={790} opacity={drawn * (1 - apart)}><div style={{ ...headline, fontSize: 66, color: color.muted, whiteSpace: "nowrap" }}>not paid</div></At>
      {TOOLS.map((icon, i) => (
        <At key={i} x={250 + i * 142} y={300} scale={enter(beat.t, you + 2 + i * 6, "bouncy") * (1 - apart)}><IconTile icon={icon} size={118} filled /></At>
      ))}
      {apart > 0 ? (
        <Stage>
          <Ground y={PAIR.ground} />
          <Shop x={PAIR.left - (1 - apart) * 1000} y={PAIR.ground} scale={PAIR.scale} tone="machine" sign="Baker 1" lit={0.75} />
          <Shop x={PAIR.right + (1 - apart) * 1000} y={PAIR.ground} scale={PAIR.scale} sign="Baker 2" lit={0.75} />
          <path d="M960 0V1080" stroke={color.text} strokeWidth={8} />
        </Stage>
      ) : null}
    </>
  );
};

/** c9: thirty tips in one window, and then in every window. */
const ThirtyTips: React.FC = () => {
  const beat = useBeat("c9");
  const typed = ramp(beat.t, [beat.at("asks"), beat.at("tips") + 4], [0, 1], ease.linear);
  const post = beat.at("posts") - 8;
  const shown = ramp(beat.t, [post, beat.at("30", 2) + 6], [0, 30], ease.linear);
  const town = beat.at("every") - 8;
  const back = ramp(beat.t, [town, beat.at("town") + 8], [0, 1], ease.inOut);
  const zoom = lerp(1, 0.29, back);
  const home = { x: lerp(560, 960, back), y: lerp(806, 640, back) };
  return (
    <>
      {times(8, (i) => <Sfx key={i} name="click" at={beat.from + post + i * 5} volume={0.8} />)}
      <Sfx name="whoosh" at={beat.from + town} volume={1.2} />
      <Stage>
        <defs><g id="same-shop"><Shop x={0} y={0} scale={1.5} tone="machine" sign="Bakery" lit={0.8}><Stock shown={shown} /></Shop></g></defs>
        <g opacity={1 - back}><Ground y={806} /></g>
        <g transform={`translate(${home.x},${home.y}) scale(${zoom})`}>
          {back > 0
            ? times(5, (row) =>
                times(9, (column) => {
                  const [cx, cy] = [column - 4, row - 2];
                  if (cx === 0 && cy === 0) return null;
                  return <use key={`${cx},${cy}`} href="#same-shop" x={cx * 730} y={cy * 760} opacity={clamp01(back * 7 - Math.hypot(cx, cy))} />;
                }),
              )
            : null}
          <use href="#same-shop" />
        </g>
      </Stage>
      <At x={1370} y={416} w={740} opacity={1 - ramp(beat.t, [town, town + 8])}>
        <Panel h="auto" style={{ background: color.bgDeep, padding: "36px 42px", fontFamily: font.mono, fontWeight: 650, fontSize: 46, color: color.text }}>
          <span style={{ color: color.machine }}>&gt; </span><Typed text="30 baking tips" progress={typed} />
        </Panel>
        <div style={{ ...headline, fontSize: 250, letterSpacing: "-0.06em", color: color.machine, marginTop: 40, opacity: ramp(beat.t, [post, post + 6]) }}>{Math.round(shown)}</div>
        <div style={{ ...headline, fontSize: 62, opacity: ramp(beat.t, [post, post + 6]) }}>tips posted</div>
      </At>
    </>
  );
};

const HELPERS: { word: string; icon: LucideIcon; label: string; y: number }[] = [
  { word: "cuts", icon: Scissors, label: "Cuts", y: 238 },
  { word: "captions", icon: CaptionsIcon, label: "Captions", y: 478 },
  { word: "resizing", icon: Scaling, label: "Resizing", y: 718 },
];

/** c10: her own ruined loaf, with the machine as the crew. */
const OwnLoaf: React.FC = () => {
  const beat = useBeat("c10");
  const wrong = beat.at("wrong") - 6;
  const cuts = beat.at("cuts");
  const captioned = beat.at("captions");
  const resize = enter(beat.t, beat.at("resizing") - 2, "smooth");
  const crew = ramp(beat.t, [beat.at("AI") - 14, beat.at("AI") + 6]);
  const frame = {
    x: lerp(960, 690, crew),
    y: 478,
    w: lerp(lerp(1180, 1010, crew), 420, resize),
    h: lerp(lerp(700, 640, crew), 700, resize),
  };
  // Three jump cuts, one per snip.
  const cut = beat.t >= cuts && beat.t < cuts + 24 ? Math.floor((beat.t - cuts) / 8) % 2 === 0 : false;
  const closer = cut ? 1.22 : 1;
  return (
    <>
      <Sfx name="click" at={beat.from + beat.at("films")} volume={1.6} />
      <Sfx name="impact" at={beat.from + beat.at("ruined")} volume={0.45} />
      {times(3, (i) => <Sfx key={i} name="click" at={beat.from + cuts + i * 8} volume={2} />)}
      <Sfx name="whoosh" at={beat.from + beat.at("resizing") - 2} volume={0.9} />
      <Stage>
        {HELPERS.map(({ word, y }) => (
          <FlowEdge key={word} from={{ x: 1370, y }} to={{ x: frame.x + frame.w / 2 + 16, y: lerp(478, y, 0.4) }} drawn={ramp(beat.t, [beat.at(word) - 12, beat.at(word)])} width={6} />
        ))}
      </Stage>
      <At {...frame} style={{ borderRadius: 26, overflow: "hidden", border: `6px solid ${color.human}`, boxSizing: "border-box", background: "linear-gradient(180deg, #6B470E, #3B2A10)", boxShadow: `0 0 100px ${color.human}44` }}>
        <svg width={frame.w} height={frame.h} viewBox={`${-frame.w / 2} 0 ${frame.w} ${frame.h}`} style={{ position: "absolute", left: -6, top: -6 }}>
          <g transform={`translate(0,${frame.h * 0.4}) scale(${closer}) translate(0,${-frame.h * 0.4})`}>
            <Baker x={lerp(-130, 0, resize)} y={frame.h - 128} scale={1.42} frame={beat.t} mood={beat.t < wrong + 30 ? "worried" : "smile"} wave={beat.t > beat.at("explains") - 4 && beat.t < beat.at("AI") ? Math.sin(beat.t / 5) * 0.7 : undefined} />
            <rect x={-900} y={frame.h - 132} width={1800} height={340} fill="#241A08" />
            <rect x={-900} y={frame.h - 138} width={1800} height={14} fill={color.humanDim} />
            <Loaf x={lerp(150, 0, resize)} y={frame.h - 66} scale={1.6} rise={lerp(1, 0, Math.min(1.1, enter(beat.t, beat.at("ruined") - 2, "bouncy")))} />
          </g>
          <circle cx={-frame.w / 2 + 54} cy={54} r={15} fill={Math.floor(beat.t / 14) % 2 ? color.text : "#FCA5A5"} />
          <text x={-frame.w / 2 + 84} y={66} fontFamily={font.mono} fontWeight={700} fontSize={34} fill={color.text}>REC</text>
          {beat.t >= wrong && resize < 0.4 ? (
            <g transform={`translate(${frame.w / 2 - 228},150) scale(${enter(beat.t, wrong, "bouncy")})`} opacity={1 - resize * 2.4}>
              <path d="M-190 -76H190Q206 -76 206 -60V44Q206 60 190 60H-60L-150 122L-116 60H-190Q-206 60 -206 44V-60Q-206 -76 -190 -76Z" fill="#F4F7FB" />
              <text y={-14} textAnchor="middle" fontFamily={font.sans} fontWeight={800} fontSize={42} letterSpacing="-0.02em" fill="#0F172A">Here’s what</text>
              <text y={34} textAnchor="middle" fontFamily={font.sans} fontWeight={800} fontSize={42} letterSpacing="-0.02em" fill="#0F172A">I got wrong</text>
            </g>
          ) : null}
          {beat.t >= captioned - 2 ? (
            <g transform={`translate(0,${frame.h - 44}) scale(${enter(beat.t, captioned - 2, "bouncy") * lerp(1, 0.8, resize)})`}>
              <rect x={-222} y={-36} width={444} height={66} rx={16} fill={color.machine} />
              <text y={12} textAnchor="middle" fontFamily={font.sans} fontWeight={850} fontSize={40} letterSpacing="-0.02em" fill={color.bg}>I rushed the starter</text>
            </g>
          ) : null}
        </svg>
      </At>
      {HELPERS.map(({ word, icon, label, y }) => (
        <Pop key={word} beat={beat} at={beat.at(word)} x={1536} y={y} w={340} volume={1.4}>
          <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
            <IconTile icon={icon} size={124} filled />
            <span style={{ ...headline, fontSize: 48 }}>{label}</span>
          </div>
        </Pop>
      ))}
    </>
  );
};

/** c11: same tools, same street, and only one window with somebody in it. */
const TwoWindows: React.FC = () => {
  const beat = useBeat("c11");
  const street = ramp(beat.t, [beat.at("Same", 2) - 4, beat.at("street") + 8], [0, 1], ease.out);
  const one = beat.at("one") - 3;
  const body = beat.at("has") - 5;
  const glow = enter(beat.t, one, "smooth");
  const her = enter(beat.t, body, "snappy");
  return (
    <>
      <Sfx name="pop" at={beat.from + beat.at("tools") - 2} volume={1.3} />
      <Sfx name="whoosh" at={beat.from + beat.at("street") - 6} volume={0.6} />
      <Sfx name="click" at={beat.from + one} volume={2} />
      <Sfx name="chime" at={beat.from + body + 2} volume={1.1} />
      <Stage>
        <Ground y={PAIR.ground} />
        <path d={`M${960 - 1100 * street} ${PAIR.ground + 13}H${960 + 1100 * street}`} stroke={color.text} strokeWidth={9} opacity={0.75 * (1 - glow)} />
        <Shop x={PAIR.left} y={PAIR.ground} scale={PAIR.scale} tone="machine" sign="Baker 1" lit={lerp(0.75, 0.12, glow)}>
          <g opacity={lerp(1, 0.34, glow)}><Stock /></g>
        </Shop>
        <Shop x={PAIR.right} y={PAIR.ground} scale={PAIR.scale} sign="Baker 2" lit={lerp(0.6, 1, glow)}>
          <Baker x={86} y={GLASS.h + 4 + (1 - her) * 180} scale={0.57} frame={beat.t} wave={beat.t > body ? Math.sin(beat.t / 4) : undefined} />
          <Loaf x={186} y={GLASS.h - 12} scale={0.44} rise={0} />
        </Shop>
      </Stage>
      {[PAIR.left, PAIR.right].map((x) =>
        TOOLS.slice(2).map((icon, i) => (
          <At key={`${x}${i}`} x={x - 108 + i * 108} y={106} scale={enter(beat.t, beat.at("tools") - 6 + i * 3, "bouncy")} opacity={1 - glow}><IconTile icon={icon} size={86} filled /></At>
        )),
      )}
    </>
  );
};

export const TrapScene: React.FC = () => {
  const [c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11] = [
    useBeat("c1"), useBeat("c2"), useBeat("c3"), useBeat("c4"), useBeat("c5"), useBeat("c6"),
    useBeat("c7"), useBeat("c8"), useBeat("c9"), useBeat("c10"), useBeat("c11"),
  ];
  const board = c1.at("The", 2) - 7;
  const windows = c7.at("And") - 6;
  return (
    <>
      <CameraRig
        background={<Background tone="neutral" second="machine" light={0.8} />}
        moves={[
          { at: c1.from + board, zoom: 1.02, over: 80 },
          { at: c1.from + c1.at("wins") + 9, zoom: 1.05, feel: "punch" },
          { at: c2.from - 6, zoom: 1, feel: "punch" },
          { at: c2.from + c2.at("One", 2), zoom: 1.04, over: 70 },
          { at: c2.from + c2.at("alike") - 10, zoom: 1, feel: "punch" },
          { at: c4.from + c4.at("294") - 14, zoom: 1.02, over: 90 },
          { at: c5.from - 6, zoom: 1, feel: "punch" },
          { at: c6.from + c6.at("blocked"), zoom: 1.03, over: 80 },
          { at: c7.from - 6, zoom: 1, feel: "punch" },
          { at: c7.from + c7.at("feel") - 4, zoom: 1.05, over: 40 },
          { at: c7.from + windows, zoom: 1, feel: "punch" },
          { at: c8.from + c8.at("sameness") - 3, zoom: 1.04, feel: "punch" },
          { at: c8.from + c8.at("You") - 6, zoom: 1, feel: "punch" },
          { at: c10.from + c10.at("ruined") - 2, zoom: 1.05, y: 520, feel: "punch" },
          { at: c10.from + c10.at("AI") - 8, zoom: 1, x: 960, y: 540, over: 26 },
          { at: c11.from + c11.at("one") - 3, zoom: 1.12, x: 1180, y: 540, over: 34 },
        ]}
        hits={[
          { at: c1.from + c1.at("wins") + 10, size: 22 },
          { at: c7.from + c7.at("landlords"), size: 10 },
          { at: c8.from + c8.at("sameness"), size: 16 },
        ]}
      >
        {c1.t < board + 6 ? <Shot from="c1" to="c2" enter="fade"><TrapSet /></Shot> : null}
        {c1.t >= board ? <Shot from="c1" to="c2" shift={board + 7} enter="up" exit="zoom"><Leaderboard /></Shot> : null}
        <Shot from="c2" to="c4" enter="zoom" exit="zoom"><Experiment /></Shot>
        <Shot from="c4" to="c5" enter="right" exit="zoom" whoosh><FirstFiveHundred /></Shot>
        <Shot from="c5" to="c6" enter="fade" exit="fade"><Universe /></Shot>
        <Shot from="c6" to="c7" enter="up" exit="down" whoosh><Leavers /></Shot>
        {c7.t < windows + 6 ? <Shot from="c7" to="c8" enter="cut"><Notice /></Shot> : null}
        {c7.t >= windows ? <Shot from="c7" to="c8" shift={windows + 7} enter="right" exit="left" whoosh><Evictions /></Shot> : null}
        <Shot from="c8" to="c9" enter="right" exit="fade"><TheLine /></Shot>
        <Shot from="c9" to="c10" enter="zoom" exit="left"><ThirtyTips /></Shot>
        <Shot from="c10" to="c11" enter="right" exit="fade" whoosh><OwnLoaf /></Shot>
        <Shot from="c11" enter="zoom"><TwoWindows /></Shot>
      </CameraRig>
      <ChapterCard scene="trap" tone="neutral" />
      <ChapterTag
        scene="trap"
        tone="neutral"
        away={[
          [c3.from + c3.at("run") - 4, c4.from],
          [c8.from + c8.at("sameness") - 11, c8.from + c8.at("You") - 4],
          [c9.from + c9.at("every") - 8, c10.from],
        ]}
      />
      <SourceTag id="doshiHauser" from={c2.from + 6} to={c3.from + 10} />
      <SourceTag id="kapwingTikTok" from={c4.from + c4.at("Kapwing")} to={c5.from - 6} />
      <SourceTag id="meta" from={c5.from + c5.at("Mark")} to={c6.from - 6} />
      <SourceTag id="sprout" from={c6.from + c6.at("Half")} to={c7.from - 6} />
      <SourceTag id="youtubePolicy" from={c7.from + c7.at("YouTube")} to={c7.from + windows} />
      <SourceTag id="kapwingRemovals" from={c7.from + c7.at("16")} to={c8.from - 6} />
    </>
  );
};
