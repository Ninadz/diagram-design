import { Briefcase, CalendarDays, Heart, ShoppingBag, Store, UserRound, type LucideIcon } from "lucide-react";
import { AbsoluteFill, interpolateColors } from "remotion";
import { Avenue } from "../components/art/Avenue";
import { Baker, Loaf } from "../components/art/Baker";
import { Figure } from "../components/art/Figure";
import { Padlock } from "../components/art/Padlock";
import { GLASS, Shop } from "../components/art/Shop";
import { Background } from "../components/Background";
import { CameraRig } from "../components/CameraRig";
import { ChapterCard, ChapterTag } from "../components/Chapter";
import { useBeat } from "../components/clock";
import { headline, Label, Spoken } from "../components/Kinetic";
import { LowerThird, SourceTag } from "../components/Labels";
import { Marked } from "../components/Marked";
import { between, clamp01, ease, enter, flash, lerp, ramp, times } from "../components/motion";
import { Sfx } from "../components/Sfx";
import { Shot } from "../components/Shot";
import { At, Count, Meter, Panel, Phone, Pop, Stage } from "../components/ui";
import { color, font, WIDTH } from "../theme";

const Pavement: React.FC<{ y: number }> = ({ y }) => (
  <>
    <rect x={-500} y={y} width={WIDTH + 1000} height={800} fill="#0B1326" />
    <rect x={-500} y={y} width={WIDTH + 1000} height={26} fill="#22304D" />
  </>
);

/** What the baker's window looks like whenever she is in it. */
const BakeryWindow: React.FC<{ frame: number; wave?: number }> = ({ frame, wave }) => (
  <>
    <Baker x={86} y={GLASS.h + 4} scale={0.57} frame={frame} wave={wave} />
    <Loaf x={186} y={GLASS.h - 12} scale={0.44} rise={1} />
  </>
);

/** a1: the street, and the sign that names it. */
const Feed: React.FC = () => {
  const beat = useBeat("a1");
  const drop = beat.at("feed") - 5;
  const land = enter(beat.t, drop, "bouncy");
  const swing = beat.t < drop ? 0 : Math.exp(-(beat.t - drop) / 24) * Math.sin((beat.t - drop) / 5) * 7;
  return (
    <>
      <Sfx name="impact" at={beat.from + drop + 3} volume={0.6} />
      <Avenue
        frame={beat.t + 60}
        dolly={(beat.t + 60) * 9}
        people={46}
        shop={(i, side) => ({ tone: (i * 3 + side) % 4 === 0 ? "human" : "neutral", lit: between(`f${i}${side}`, 0.28, 0.72) })}
      />
      <Stage>
        <g transform={`translate(960,${lerp(-420, 0, land)}) rotate(${swing},0,-60)`}>
          <path d="M-250 -80V120M250 -80V120" stroke={color.muted} strokeWidth={8} />
          <rect x={-340} y={120} width={680} height={190} rx={26} fill={color.bgDeep} stroke={color.text} strokeWidth={8} />
          <text y={256} textAnchor="middle" fontFamily={font.sans} fontWeight={850} fontSize={128} letterSpacing="-0.04em" fill={color.text}>The feed</text>
        </g>
      </Stage>
    </>
  );
};

/** a2: one window, two passers-by, two verdicts. */
const ShopWindow: React.FC = () => {
  const beat = useBeat("a2");
  const ground = 806;
  const on = beat.at("on", 2);
  const go = beat.at("in", 3);
  const heart = beat.at("heartbeat");
  const beats = Math.max(flash(beat.t, heart, 9), flash(beat.t, heart + 11, 10));
  const first = beat.at("glance") - 30;
  // The first one slows down to look, then carries on. The second walks in.
  const firstX = ramp(beat.t, [first, first + 34], [-120, 700], ease.out) + ramp(beat.t, [on - 8, on + 46], [0, 1500], ease.in);
  const secondX = ramp(beat.t, [on - 4, go + 2], [-260, 1175], ease.inOut);
  const inside = ramp(beat.t, [go + 2, go + 14]);
  const door = ramp(beat.t, [go - 12, go - 2]) * (1 - ramp(beat.t, [go + 16, go + 28]));
  return (
    <>
      <Sfx name="impact" at={beat.from + heart} volume={0.35} />
      <Sfx name="impact" at={beat.from + heart + 11} volume={0.28} />
      <Sfx name="click" at={beat.from + go - 8} />
      <Sfx name="chime" at={beat.from + go + 4} volume={0.8} />
      <Stage>
        <Shop x={120} y={ground} scale={1.4} tone="neutral" lit={0.22} />
        <Shop x={1800} y={ground} scale={1.4} tone="neutral" lit={0.22} />
        <Pavement y={ground} />
        <Shop x={960} y={ground} scale={1.68} sign="You" lit={0.85 + 0.15 * beats} door={door}>
          <BakeryWindow frame={beat.t} wave={beat.t > go - 30 ? Math.sin(beat.t / 4) : undefined} />
        </Shop>
        <Figure x={firstX} y={ground + 92} h={330} pose={beat.t > first + 30 && beat.t < on - 8 ? "stand" : "walk"} phase={firstX / 52} tint="#9FB0C8" />
        {beat.t > on - 4 && inside < 1 ? (
          <Figure x={secondX} y={lerp(ground + 70, ground + 4, inside)} h={lerp(320, 250, inside)} pose="walk" phase={secondX / 52} tint={color.text} opacity={1 - inside} />
        ) : null}
      </Stage>
      <Pop beat={beat} at={heart} until={beat.at("on", 2) - 6} x={1470} y={250} sfx={null}>
        <Heart size={190 * (1 + beats * 0.22)} fill={color.human} color={color.human} />
      </Pop>
    </>
  );
};

// Real UTC offsets, so the four clocks always agree with each other.
const CITIES = [
  { name: "São Paulo", offset: -3 },
  { name: "Lagos", offset: 1 },
  { name: "Mumbai", offset: 5.5 },
  { name: "Seoul", offset: 9 },
];
const CUES = ["And", "this", "night", "every"];

const skyAt = (hour: number) =>
  interpolateColors(
    hour,
    [0, 5, 6.5, 9, 16, 18, 20, 24],
    ["#0A1228", "#101B38", "#9A5F2B", "#2F7FAE", "#3A8CBB", "#A8662A", "#121D3C", "#0A1228"],
  );

const clockText = (hour: number) => {
  const minutes = Math.floor(hour * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};

/** a3, first half: the same window in four cities, never closed. */
const Cities: React.FC = () => {
  const beat = useBeat("a3");
  const utc = 11 + beat.t * 0.055;
  // The row makes room as each city arrives, so it is always centred.
  const arrived = CUES.map((word, i) => (i === 0 ? 1 : enter(beat.t, beat.at(word) - 6, "smooth")));
  const total = arrived.reduce((sum, a) => sum + a, 0);
  return (
    <>
      {CITIES.map((city, i) => {
        const hour = (((utc + city.offset) % 24) + 24) % 24;
        const night = hour < 6 || hour > 18.6;
        return (
          <Pop key={city.name} beat={beat} at={beat.at(CUES[i]!)} x={960 + (i - (total - 1) / 2) * 412} y={488} w={388} h={660} from="down" sfx="pop" volume={1.3}>
            <div style={{ position: "relative", height: "100%", borderRadius: 26, overflow: "hidden", border: `3px solid ${color.line}`, background: `linear-gradient(180deg, ${skyAt(hour)}, ${skyAt((hour + 23.2) % 24)})` }}>
              <svg width={388} height={660} viewBox="0 30 388 660" style={{ position: "absolute" }}>
                {night ? times(16, (n) => <circle key={n} cx={between(`${i}sx${n}`, 14, 372)} cy={between(`${i}sy${n}`, 150, 330)} r={between(`${i}sr${n}`, 1.2, 3)} fill="#FFFFFF" opacity={0.75} />) : null}
                <circle cx={300} cy={night ? 218 : 226} r={30} fill={night ? "#E8EEF9" : "#FFE3A8"} />
                {night ? <circle cx={287} cy={209} r={27} fill={skyAt(hour)} /> : null}
                <rect y={618} width={388} height={80} fill="#0B1326" />
                <Shop x={194} y={622} scale={0.82} sign="You" lit={1}><BakeryWindow frame={beat.t + i * 31} /></Shop>
              </svg>
              <div style={{ position: "absolute", top: 28, left: 30, fontFamily: font.sans, fontWeight: 800, fontSize: 42, color: color.text, letterSpacing: "-0.02em" }}>{city.name}</div>
              <div style={{ position: "absolute", top: 80, left: 30, fontFamily: font.mono, fontWeight: 600, fontSize: 38, color: color.text }}>{clockText(hour)}</div>
            </div>
          </Pop>
        );
      })}
    </>
  );
};

const VISITORS: { word: string; label: string; prop: "briefcase" | "calendar" | "bag"; icon: LucideIcon }[] = [
  { word: "hires", label: "hire you", prop: "briefcase", icon: Briefcase },
  { word: "books", label: "book you", prop: "calendar", icon: CalendarDays },
  { word: "buys", label: "buy from you", prop: "bag", icon: ShoppingBag },
];

/** a3, second half: everybody checks the window first. */
const Visitors: React.FC = () => {
  const beat = useBeat("a3");
  const ground = 806;
  const look = beat.at("look");
  const gaze = ramp(beat.t, [look - 4, look + 12]);
  return (
    <>
      <Stage>
        <Pavement y={ground} />
        <Shop x={620} y={ground} scale={1.5} sign="You" lit={0.8 + 0.2 * gaze}><BakeryWindow frame={beat.t} wave={beat.t > look ? Math.sin(beat.t / 4) : undefined} /></Shop>
        {VISITORS.map(({ word, prop }, i) => {
          const at = beat.at(word) - 16;
          const x = ramp(beat.t, [at, at + 24], [2100, 1080 + i * 270], ease.out);
          const arrived = beat.t >= at + 22;
          return (
            <g key={word}>
              {gaze > 0 ? (
                <path d={`M${x - 26} 512L${520 + i * 55} 560`} pathLength={1} stroke={color.human} strokeWidth={5} strokeDasharray={`${gaze} 2`} opacity={0.75} />
              ) : null}
              {beat.t > at ? <Figure x={x} y={ground + 74} h={350} flip pose={arrived ? "stand" : "walk"} phase={x / 50} tint={["#C7D2E2", "#9FB0C8", "#E8EEF6"][i]} prop={prop} propTint={color.human} /> : null}
            </g>
          );
        })}
      </Stage>
      {VISITORS.map(({ word, label, icon: Glyph }, i) => (
        <Pop key={word} beat={beat} at={beat.at(word)} x={1080 + i * 270} y={330 - (i % 2) * 96} from="up" volume={1.3}>
          <Panel w="auto" h="auto" tone="human" glow={0.3} style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 24px", whiteSpace: "nowrap" }}>
            <Glyph size={42} color={color.human} />
            <span style={{ fontFamily: font.sans, fontWeight: 750, fontSize: 38, color: color.text }}>{label}</span>
          </Panel>
        </Pop>
      ))}
    </>
  );
};

/** a4 and a11 share the shop, so the locks that slam on are the ones that open. */
const LockedShop: React.FC<{ shut: number; first: number; second: number; open: number; fall: number; lit: number }> = ({ shut, first, second, open, fall, lit }) => {
  const ground = 806;
  return (
    <Stage>
      <Pavement y={ground} />
      <Shop x={960} y={ground} scale={1.68} sign="You" shutter={shut} lit={lit} />
      {[{ land: first, x: 750, label: "" }, { land: second, x: 950, label: "" }].map(({ land, x }, i) =>
        land > 0 ? (
          <g key={x} transform={`translate(${x},${lerp(-260, 520, land) + fall * fall * 720}) rotate(${fall * (i ? 38 : -46)})`} opacity={1 - ramp(fall * 100, [60, 100])}>
            <Padlock x={0} y={0} scale={1.02} open={open} tint={color.muted} />
          </g>
        ) : null,
      )}
    </Stage>
  );
};

const LocksOn: React.FC = () => {
  const beat = useBeat("a4");
  const slam = beat.at("years") - 2;
  const first = beat.at("two") - 2;
  const second = beat.at("locks") - 1;
  return (
    <>
      <Sfx name="impact" at={beat.from + slam + 5} />
      <Sfx name="click" at={beat.from + first + 4} volume={1.6} />
      <Sfx name="click" at={beat.from + second + 4} volume={1.6} />
      <LockedShop shut={ramp(beat.t, [slam, slam + 7], [0, 1], ease.in)} first={enter(beat.t, first, "slam")} second={enter(beat.t, second, "slam")} open={0} fall={0} lit={1 - ramp(beat.t, [slam, slam + 7])} />
    </>
  );
};

const LocksOff: React.FC = () => {
  const beat = useBeat("a11");
  const both = beat.at("Both");
  const open = beat.at("open") - 2;
  const time = beat.at("time");
  return (
    <>
      <Sfx name="click" at={beat.from + open} volume={2} />
      <Sfx name="chime" at={beat.from + open + 1} />
      <Sfx name="whoosh" at={beat.from + time - 8} volume={1.3} />
      <Sfx name="impact" at={beat.from + time} volume={0.7} />
      <LockedShop shut={1 - ramp(beat.t, [time - 8, time + 2], [0, 1], ease.in)} first={1} second={1} open={enter(beat.t, open, "bouncy")} fall={ramp(beat.t, [open + 14, open + 36], [0, 1], ease.linear)} lit={enter(beat.t, time - 1, "bouncy")} />
      <AbsoluteFill style={{ top: 850, height: 130, alignItems: "center", justifyContent: "center" }}>
        {beat.t < both - 3 ? <Spoken beat="a11" words={[0, 2]} size={118} tone="human" /> : beat.t < beat.at("At") - 3 ? <Spoken beat="a11" words={[2, 4]} size={118} tone="human" /> : <Spoken beat="a11" words={[4, 8]} size={118} tone="human" />}
      </AbsoluteFill>
    </>
  );
};

const LockTitle: React.FC<{ number: number; name: string; from: number; to: number }> = ({ number, name, from, to }) => (
  <LowerThird
    title={`Lock ${number}: ${name}`}
    icon={<svg width={36} height={52} viewBox="-78 -110 156 228"><Padlock x={0} y={0} /></svg>}
    from={from}
    to={to}
    tone="human"
    bottom={870}
  />
);

const FOLLOWERS = times(5, (i) => ({ x: 960 + Math.cos(i * 1.257 - 1.2) * 232, y: 470 + Math.sin(i * 1.257 - 1.2) * 190 }));

/** Scattered over the frame, outside the circle of people who know you. */
const STRANGERS = times(900, (i) => ({ x: between(`stx${i}`, 190, 1730), y: between(`sty${i}`, 150, 815) }))
  .filter(({ x, y }) => ((x - 960) / 385) ** 2 + ((y - 470) / 318) ** 2 > 1 && (x > 640 || y > 260))
  .reduce<{ x: number; y: number }[]>(
    (kept, spot) => (kept.every((k) => Math.hypot(k.x - spot.x, k.y - spot.y) > 104) ? [...kept, spot] : kept),
    [],
  )
  .sort((p, q) => Math.hypot(p.x - 960, p.y - 470) - Math.hypot(q.x - 960, q.y - 470));

/** a5 and a6: who can see you, before and after the feeds started suggesting. */
const Network: React.FC = () => {
  const before = useBeat("a5");
  const after = useBeat("a6");
  const know = before.at("only");
  const none = before.at("No");
  const open = after.at("strangers") - 6;
  const knownOn = enter(before.t, know - 8, "snappy") * (1 - ramp(before.t, [none, none + 14]) * 0.75);
  const wave = after.t - open;
  const quoted = ramp(after.t, [after.at("TikTok") - 8, after.at("TikTok") + 8]);
  return (
    <>
      <Sfx name="pop" at={before.from + know - 6} volume={1.4} />
      <Sfx name="whoosh" at={after.from + open} volume={1.2} />
      {times(6, (i) => <Sfx key={i} name="pop" at={after.from + open + 4 + i * 4} volume={0.6} />)}
      <AbsoluteFill style={{ opacity: 1 - quoted * 0.86, transform: `scale(${1 + quoted * 0.08})` }}>
        <Stage>
          <ellipse cx={960} cy={470} rx={330} ry={276} fill={`${color.human}10`} stroke={color.human} strokeWidth={4} strokeDasharray="14 14" strokeDashoffset={-before.t * 0.6} opacity={enter(before.t, 4) * (1 - ramp(wave, [0, 10]))} />
          {STRANGERS.map(({ x, y }, i) => {
            const delay = i * 0.75;
            const drawn = clamp01((wave - delay) / 10);
            const reached = clamp01((wave - delay - 8) / 6);
            return (
              <g key={i}>
                {drawn > 0 ? <path d={`M960 470L${lerp(960, x, drawn)} ${lerp(470, y, drawn)}`} stroke={color.machine} strokeWidth={3.5} opacity={0.6} /> : null}
                <g transform={`translate(${x},${y + Math.sin(before.t / 24 + i) * 4}) scale(${1 + 0.35 * Math.sin(Math.PI * reached)})`}>
                  <circle r={31} fill={reached > 0.5 ? color.machineDeep : color.panel} stroke={reached > 0.5 ? color.machine : color.line} strokeWidth={4} />
                  <UserRound x={-18} y={-18} size={36} color={reached > 0.5 ? color.machine : color.faint} />
                </g>
              </g>
            );
          })}
          {FOLLOWERS.map(({ x, y }, i) => (
            <g key={i} opacity={knownOn}>
              <path d={`M960 470L${x} ${y}`} stroke={color.human} strokeWidth={6} />
              <circle cx={x} cy={y} r={37} fill={color.humanDeep} stroke={color.human} strokeWidth={5} />
              <UserRound x={x - 21} y={y - 21} size={42} color={color.human} />
            </g>
          ))}
          <g transform={`translate(960,470) scale(${enter(before.t, -5, "bouncy") * (1 + 0.08 * flash(after.t, open, 12))})`}>
            <rect x={-78} y={-78} width={156} height={156} rx={38} fill={color.human} />
            <Store x={-46} y={-46} size={92} strokeWidth={2} color={color.bg} />
          </g>
        </Stage>
      </AbsoluteFill>
      <Pop beat={after} at={after.at("TikTok")} x={960} y={468} w={1420} from="down" sfx="impact" volume={0.6}>
        <Quote />
      </Pop>
    </>
  );
};

const Quote: React.FC = () => {
  const { t, at } = useBeat("a6");
  return (
    <Panel h="auto" tone="machine" glow={0.4} style={{ padding: "58px 70px 54px" }}>
      <div style={{ fontFamily: font.sans, fontWeight: 700, fontSize: 60, lineHeight: 1.34, letterSpacing: "-0.02em", color: color.text }}>
        “<Marked t={t} at={at("follower")}>Neither follower count</Marked> nor whether the account has had previous high-performing videos <Marked t={t} at={at("not")}>are direct factors</Marked> in the recommendation system.”
      </div>
      <Label size={34} style={{ marginTop: 34 }}>TikTok, on how it recommends videos</Label>
    </Panel>
  );
};

/** a7: nobody follows her, everybody sees her. */
const Overnight: React.FC = () => {
  const beat = useBeat("a7");
  const zero = beat.at("zero");
  const million = beat.at("million");
  const views = ramp(beat.t, [million - 30, million + 12], [0, 1], ease.inOut) ** 2.2;
  const sun = ramp(beat.t, [zero, million + 20], [0, 1], ease.out);
  return (
    <>
      <Sfx name="riser" at={beat.from + million - 62} />
      <Sfx name="chime" at={beat.from + million + 8} volume={1.1} />
      <AbsoluteFill style={{ background: `radial-gradient(48% 62% at 50% ${lerp(118, 62, sun)}%, ${color.human}88, transparent)`, opacity: sun }} />
      <At x={960} y={470} rotate={-2} scale={1 + 0.04 * flash(beat.t, million + 10, 12)}>
        <Phone w={400} h={760} tone="human">
          <div style={{ height: "100%", background: `linear-gradient(180deg, #3B2A10, #6B470E)` }}>
            <svg width={378} height={740} style={{ position: "absolute" }}>
              <Baker x={188} y={560} scale={1.16} frame={beat.t} wave={beat.t > million ? Math.sin(beat.t / 4) : undefined} />
              <rect y={556} width={400} height={200} fill="#2A1D0A" />
              <Loaf x={188} y={576} scale={0.92} rise={1} />
            </svg>
            <div style={{ position: "absolute", left: 30, bottom: 44, fontFamily: font.sans, fontWeight: 800, fontSize: 36, color: color.text }}>Baker, video no. 1</div>
          </div>
        </Phone>
      </At>
      <Pop beat={beat} at={zero} x={450} y={450} from="left">
        <div style={{ textAlign: "center" }}><div style={{ ...headline, fontSize: 330 }}>0</div><div style={{ ...headline, fontSize: 66, color: color.muted }}>followers</div></div>
      </Pop>
      <At x={1474} y={450} opacity={ramp(beat.t, [million - 34, million - 26])}>
        <div style={{ textAlign: "center" }}>
          <div style={{ ...headline, fontSize: 126, letterSpacing: "-0.05em", height: 330, display: "grid", placeItems: "center", color: color.human }}><Count value={1_000_000} progress={views} /></div>
          <div style={{ ...headline, fontSize: 66, color: color.muted }}>people</div>
        </div>
      </At>
    </>
  );
};

const ITEMS = [
  { word: "camera", name: "Camera", cost: "$$$" },
  { word: "script", name: "Script", cost: "$$" },
  { word: "editor", name: "Editor", cost: "$$$" },
  { word: "weekend", name: "Your weekend", cost: "gone" },
];

/** Torn paper edge along the bottom, `at` percent of the way down. */
const tornEdge = (at: number) =>
  times(21, (i) => `${100 - i * 5}% ${at - (i % 2 ? 0 : 2.6)}%`).join(", ");

const Receipt: React.FC<{ lines: number[]; total: number; half?: "top" | "bottom"; length?: number }> = ({ lines, total, half, length = 1 }) => (
  <div
    style={{
      width: 620,
      height: 690,
      padding: "44px 52px",
      boxSizing: "border-box",
      background: "#F4F7FB",
      color: "#0F172A",
      fontFamily: font.mono,
      clipPath:
        half === "top"
          ? "polygon(0 0, 100% 0, 100% 22%, 0 32%)"
          : `polygon(${half === "bottom" ? "0 32%, 100% 22%" : "0 0, 100% 0"}, ${tornEdge(Math.min(1, length) * 100)})`,
    }}
  >
    <div style={{ fontWeight: 800, fontSize: 46, textAlign: "center" }}>Rent</div>
    <div style={{ fontWeight: 500, fontSize: 29, textAlign: "center", marginTop: 6 }}>one decent video</div>
    <div style={{ borderTop: "4px dashed #94A3B8", margin: "30px 0 14px" }} />
    {ITEMS.map((item, i) => (
      <div key={item.word} style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 42, lineHeight: "76px", clipPath: `inset(0 ${(1 - lines[i]!) * 100}% 0 0)` }}>
        <span>{item.name}</span><span>{item.cost}</span>
      </div>
    ))}
    <div style={{ borderTop: "4px dashed #94A3B8", margin: "14px 0 20px" }} />
    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: 48, opacity: total }}><span>Total</span><span>too much</span></div>
  </div>
);

/** a8 and a9: the bill comes in, then gets cut. */
const Rent: React.FC = () => {
  const bill = useBeat("a8");
  const cut = useBeat("a9");
  // The lock snaps shut, then shrinks into the heading as the bill arrives.
  const shut = bill.at("lock") - 1;
  const rent = bill.at("rent");
  const tuck = enter(bill.t, rent - 9, "smooth");
  const drop = (enter(bill.t, rent - 4, "snappy") - 1) * 260;
  const slice = cut.at("cut") - 1;
  const lines = ITEMS.map(({ word }) => ramp(bill.t, [bill.at(word) - 3, bill.at(word) + 7], [0, 1], ease.out));
  const feed = 0.3 * ramp(bill.t, [rent - 1, rent + 12], [0, 1], ease.out) + 0.115 * lines.reduce((sum, line) => sum + line, 0) + 0.24 * ramp(bill.t, [bill.at("weekend") + 6, bill.at("weekend") + 14]);
  const apart = ramp(cut.t, [slice + 3, slice + 30], [0, 1], ease.in);
  const blade = ramp(cut.t, [slice - 6, slice + 5], [-0.35, 1.35], ease.linear);
  const aside = ramp(cut.t, [slice + 16, slice + 44]);
  const share = ramp(cut.t, [cut.at("93%") - 2, cut.at("93%") + 34], [0, 1], ease.out);
  const x = lerp(960, 480, aside);
  return (
    <>
      <Sfx name="click" at={bill.from + shut} volume={2} />
      <Sfx name="whoosh" at={bill.from + rent - 7} volume={0.8} />
      {ITEMS.map(({ word }) => <Sfx key={word} name="click" at={bill.from + bill.at(word) - 2} volume={1.5} />)}
      {tuck < 0.95 ? (
        <Stage>
          <g opacity={1 - clamp01((tuck - 0.82) / 0.12)}><Padlock x={lerp(960, 196, tuck)} y={lerp(440, 175, tuck)} scale={lerp(2.5, 0.23, tuck) * (1 + 0.07 * flash(bill.t, shut, 9))} open={1 - enter(bill.t, shut - 3, "slam")} /></g>
        </Stage>
      ) : null}
      <Sfx name="impact" at={bill.from + bill.at("weekend") + 12} volume={0.5} />
      <Sfx name="whoosh" at={cut.from + slice - 8} volume={1.6} />
      <Sfx name="impact" at={cut.from + slice + 1} volume={0.6} />
      {cut.t < slice ? (
        <At x={960} y={478 + drop} w={620} h={690}>
          <Receipt lines={lines} total={ramp(bill.t, [bill.at("weekend") + 10, bill.at("weekend") + 16])} length={feed} />
        </At>
      ) : (
        <>
          <At x={x} y={478 + apart * 1100} rotate={apart * 24} opacity={1 - ramp(apart * 100, [70, 100])}><Receipt lines={[1, 1, 1, 1]} total={1} half="bottom" /></At>
          <At x={x} y={lerp(478, 640, aside)} rotate={lerp(0, -4, aside)}><Receipt lines={[1, 1, 1, 1]} total={1} half="top" /></At>
          <At x={480} y={600} opacity={aside}><div style={{ ...headline, fontSize: 82, color: color.machine, textAlign: "center", whiteSpace: "nowrap" }}>almost nothing</div></At>
        </>
      )}
      <At x={960} y={140 + drop} opacity={cut.t < slice ? 1 : 0}><div style={{ width: 760, height: 34, borderRadius: 17, background: color.panelHigh, border: `3px solid ${color.line}`, boxSizing: "border-box" }} /></At>
      {blade > -0.35 && blade < 1.35 ? (
        <Stage><path d={`M${560 + blade * 800 - 260} ${404 - blade * 70 + 23}L${560 + blade * 800} ${404 - blade * 70}`} stroke="#D7F1FF" strokeWidth={13} strokeLinecap="round" /><path d={`M${560 + blade * 800 - 520} ${404 - blade * 70 + 46}L${560 + blade * 800} ${404 - blade * 70}`} stroke={color.machine} strokeWidth={30} strokeLinecap="round" opacity={0.45} /></Stage>
      ) : null}
      <At x={1310} y={470} w={820} opacity={ramp(share * 100, [0, 4])}>
        <div style={{ ...headline, fontSize: 310, letterSpacing: "-0.06em", color: color.machine }}><Count value={93} progress={share} suffix="%" /></div>
        <Meter value={0.93} progress={share} w={780} h={36} />
        <div style={{ ...headline, fontSize: 56, lineHeight: 1.15, marginTop: 34 }}>say creative AI helps them<br />make content faster</div>
      </At>
    </>
  );
};

const BLOCKS = times(15, (i) => ({ x: -60 + i * 138, w: 124, h: between(`tower${i}`, 330, 690) }));

/** a10: window after window, a whole city of them. */
const City: React.FC = () => {
  const beat = useBeat("a10");
  const start = beat.at("million") - 14;
  const on = ramp(beat.t, [start, start + 62], [0, 1], ease.inOut);
  const lights = 0.14 * ramp(beat.t, [0, start], [0, 1], ease.linear) + 0.86 * on;
  return (
    <>
      <Sfx name="riser" at={beat.from + start - 24} volume={0.8} />
      {times(8, (i) => <Sfx key={i} name="click" at={beat.from + start + 8 + i * 5} volume={0.6} />)}
      <Stage>
        {BLOCKS.map(({ x, w, h }, b) => (
          <g key={b}>
            <rect x={x} y={900 - h} width={w} height={h + 300} fill={b % 2 ? "#1A2948" : "#203153"} />
            {times(Math.floor(h / 46) * 3, (i) => {
              const lit = clamp01((lights * 1.15 - between(`w${b}-${i}`, 0, 1)) * 9);
              return <rect key={i} x={x + 14 + (i % 3) * 34} y={918 - h + Math.floor(i / 3) * 46} width={26} height={31} rx={3} fill={lit > 0 ? color.machine : "#33476B"} opacity={lit > 0 ? 0.35 + 0.65 * lit : 1} />;
            })}
          </g>
        ))}
        <rect x={-300} y={560} width={WIDTH + 600} height={800} fill="url(#city-fade)" />
        <linearGradient id="city-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color.bg} stopOpacity={0} /><stop offset="0.42" stopColor={color.bg} stopOpacity={0.94} /></linearGradient>
      </Stage>
      <AbsoluteFill style={{ background: `radial-gradient(46% 34% at 50% 40%, ${color.bg}F0 20%, ${color.bg}A6 60%, transparent)`, opacity: ramp(beat.t, [start - 8, start + 8]) }} />
      <At x={960} y={430} opacity={ramp(beat.t, [start, start + 8])} scale={lerp(0.86, 1, enter(beat.t, start, "smooth"))}>
        <div style={{ textAlign: "center", whiteSpace: "nowrap" }}>
          <div style={{ ...headline, fontSize: 236, letterSpacing: "-0.055em" }}><Count value={1_000_000} progress={on} suffix="+" /></div>
          <div style={{ ...headline, fontSize: 64, marginTop: 14 }}>channels a day using YouTube’s AI tools</div>
        </div>
      </At>
    </>
  );
};

const TENANTS = [
  { word: "dentist", sign: "Dentist" },
  { word: "landlord", sign: "Landlord" },
  { word: "competitor", sign: "Competitor" },
];

/** a12: everyone you know opens up, then the whole street does. */
const OpeningDay: React.FC = () => {
  const beat = useBeat("a12");
  const ground = 790;
  const wide = beat.at("best") - 10;
  const last = beat.at("last");
  if (beat.t < wide) {
    return (
      <Stage>
        <Pavement y={ground} />
        {TENANTS.map(({ word, sign }, i) => {
          const at = beat.at(word) - 3;
          const land = enter(beat.t, at, "bouncy");
          return (
            <g key={word} transform={`translate(0,${(1 - land) * 40})`}>
              <Sfx name="pop" at={beat.from + at} volume={1.5} />
              <Shop x={400 + i * 560} y={ground} scale={1.25} tone="machine" sign={sign} lit={land} shutter={1 - land} />
            </g>
          );
        })}
        {times(4, (i) => {
          const x = beat.t * 14.5 - 200 - i * 235;
          return <Figure key={i} x={x} y={ground + 80 + i * 14} h={290} pose="run" phase={beat.t * 0.5 + i} tint={["#C7D2E2", "#9FB0C8", "#7F92B0", "#E8EEF6"][i]} />;
        })}
      </Stage>
    );
  }
  const t = beat.t - wide;
  const chase = ramp(beat.t, [last - 20, beat.length + 10], [-260, 1300], ease.linear);
  return (
    <>
      <Sfx name="whoosh" at={beat.from + wide - 4} />
      {times(9, (i) => <Sfx key={i} name="click" at={beat.from + wide + 8 + i * 7} volume={0.7} />)}
      <Avenue
        frame={beat.t}
        dolly={t * 15}
        people={54}
        gait="run"
        shop={(i, side) => ({ tone: "machine", lit: clamp01((t - 8 - i * 9 - (side > 0 ? 4 : 0)) / 8) })}
      />
      <Stage>{beat.t > last - 20 ? <Figure x={chase} y={1010} h={430} pose="run" phase={beat.t * 0.55} tint={color.text} /> : null}</Stage>
    </>
  );
};

export const StreetScene: React.FC = () => {
  const [a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12] = [
    useBeat("a2"), useBeat("a3"), useBeat("a4"), useBeat("a5"), useBeat("a6"),
    useBeat("a7"), useBeat("a8"), useBeat("a9"), useBeat("a10"), useBeat("a11"), useBeat("a12"),
  ];
  const split = a3.at("Before") - 6;
  return (
    <>
      <CameraRig
        background={<Background tone="human" second="machine" />}
        moves={[
          { at: a2.from + 20, zoom: 1.09, y: 525, over: 170 },
          { at: a3.from - 6, zoom: 1, x: 960, y: 540, feel: "punch" },
          { at: a3.from + split + 20, zoom: 1.05, x: 1014, over: 120 },
          { at: a4.from - 6, zoom: 1, x: 960, feel: "punch" },
          { at: a4.from + a4.at("locks"), zoom: 1.06, feel: "punch" },
          { at: a5.from - 6, zoom: 1, y: 540, feel: "punch" },
          { at: a5.from + a5.at("No"), zoom: 1.08, y: 500, over: 60 },
          { at: a6.from + 2, zoom: 1, y: 540, over: 26 },
          { at: a9.from + a9.at("cut") - 1, zoom: 1.05, feel: "punch" },
          { at: a9.from + a9.at("cut") + 16, zoom: 1, over: 30 },
          { at: a10.from, zoom: 1.12, over: 2 },
          { at: a10.from + 4, zoom: 1, over: 150 },
          { at: a11.from + a11.at("time"), zoom: 1.08, y: 560, feel: "punch" },
          { at: a12.from - 6, zoom: 1, y: 540, feel: "punch" },
        ]}
        hits={[
          { at: a4.from + a4.at("years") + 4, size: 16 },
          { at: a4.from + a4.at("locks"), size: 10 },
          { at: a9.from + a9.at("cut"), size: 14 },
          { at: a11.from + a11.at("time"), size: 12 },
        ]}
      >
        <Shot from="a1" to="a2" enter="cut" exit="zoom"><Feed /></Shot>
        <Shot from="a2" to="a3" enter="zoom" exit="left"><ShopWindow /></Shot>
        {a3.t < split + 6 ? <Shot from="a3" to="a4" enter="right"><Cities /></Shot> : null}
        {a3.t >= split ? <Shot from="a3" to="a4" shift={split + 7} enter="up" exit="cut"><Visitors /></Shot> : null}
        <Shot from="a4" to="a5" enter="cut" exit="zoom"><LocksOn /></Shot>
        <Shot from="a5" to="a7" enter="zoom" exit="up"><Network /></Shot>
        <Shot from="a7" to="a8" enter="up" exit="left" whoosh><Overnight /></Shot>
        <Shot from="a8" to="a10" enter="right" exit="down"><Rent /></Shot>
        <Shot from="a10" to="a11" enter="down" exit="zoom" whoosh><City /></Shot>
        <Shot from="a11" to="a12" enter="cut" exit="left"><LocksOff /></Shot>
        <Shot from="a12" enter="right" whoosh><OpeningDay /></Shot>
      </CameraRig>
      <ChapterCard scene="street" tone="human" />
      <ChapterTag scene="street" tone="human" />
      <LockTitle number={1} name="location" from={a5.from + a5.at("location") - 4} to={a6.from + a6.at("strangers") - 4} />
      <LockTitle number={2} name="rent" from={a8.from + a8.at("rent") - 4} to={a9.from + a9.at("cut") + 10} />
      <SourceTag id="tiktok" from={a6.from + a6.at("TikTok")} to={a7.from - 5} />
      <SourceTag id="adobe" from={a9.from + a9.at("93%")} to={a10.from - 5} />
      <SourceTag id="youtubeLetter" from={a10.from + a10.at("million")} to={a11.from - 5} />
    </>
  );
};
