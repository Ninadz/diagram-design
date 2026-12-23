import { Eye, Play, Timer, Trash2, type LucideIcon } from "lucide-react";
import { AbsoluteFill } from "remotion";
import { Avenue } from "../components/art/Avenue";
import { Bust, crowd, Stampede } from "../components/art/Figure";
import { CARD, ProfileCard } from "../components/art/ProfileCard";
import { Background } from "../components/Background";
import { CameraRig } from "../components/CameraRig";
import { useBeat } from "../components/clock";
import { headline, Label, Slam, Spoken } from "../components/Kinetic";
import { between, clamp01, ease, enter, flash, lerp, ramp, times } from "../components/motion";
import { Sfx } from "../components/Sfx";
import { Shot } from "../components/Shot";
import { At, Count, Panel, Pop } from "../components/ui";
import { color, font, HEIGHT, WIDTH } from "../theme";

const COLUMNS = 5;
const GAP = 24;

/** h1: a wall of individuals, until the scan line has been over it. */
const Wall: React.FC = () => {
  const beat = useBeat("h1");
  const turnStart = beat.at("So") - 6;
  const scan = ramp(beat.t, [turnStart, turnStart + 30], [-0.12, 1.12], ease.inOut);
  const left = (WIDTH - COLUMNS * CARD.w - (COLUMNS - 1) * GAP) / 2;
  const punch = flash(beat.t, beat.at("apart"), 16);
  const second = beat.t >= turnStart;
  return (
    <AbsoluteFill>
      <Sfx name="riser" at={beat.from + turnStart - 62} volume={0.7} />
      <Sfx name="whoosh" at={beat.from + turnStart} />
      <Sfx name="impact" at={beat.from + beat.at("apart")} />
      <svg width={WIDTH} height={HEIGHT} style={{ position: "absolute", overflow: "visible", transform: `scale(${1.09 + beat.t * 0.00055 + punch * 0.03})` }}>
        <clipPath id="profile-clip"><rect width={CARD.w} height={200} rx={6} /></clipPath>
        {times(15, (i) => {
          const column = i % COLUMNS;
          const row = Math.floor(i / COLUMNS);
          const x = left + column * (CARD.w + GAP);
          const y = 42 + row * (CARD.h + GAP);
          const reached = clamp01((scan * WIDTH - x - CARD.w * 0.3) / 230);
          const sway = Math.sin(beat.t / 21 + i * 1.9) * 5 * (1 - reached);
          return (
            <g key={i} transform={`translate(${x},${y + sway}) rotate(${sway * 0.24},176,158)`}>
              <ProfileCard index={i} same={reached} />
            </g>
          );
        })}
        {scan > -0.1 && scan < 1.1 ? (
          <g transform={`translate(${scan * WIDTH},0)`}>
            <rect x={-190} y={-60} width={190} height={HEIGHT + 120} fill="url(#scan-glow)" />
            <rect x={-5} y={-60} width={10} height={HEIGHT + 120} fill="#E0F6FF" />
            <linearGradient id="scan-glow"><stop offset="0" stopColor={color.machine} stopOpacity={0} /><stop offset="1" stopColor={color.machine} stopOpacity={0.55} /></linearGradient>
          </g>
        ) : null}
      </svg>
      <AbsoluteFill style={{ background: `linear-gradient(180deg, transparent 12%, ${color.bgDeep}E6 34%, ${color.bgDeep}F2 50%, ${color.bgDeep}E6 66%, transparent 88%)` }} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        {second ? (
          <>
            <Spoken beat="h1" words={[8, 13]} size={124} />
            <Spoken beat="h1" words={[13, 17]} size={172} style={{ marginTop: 10 }} />
          </>
        ) : (
          <>
            <Spoken beat="h1" words={[0, 5]} size={118} />
            <Spoken beat="h1" words={[5, 8]} size={182} tone="human" style={{ marginTop: 6 }} />
          </>
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Tooth: React.FC = () => (
  <svg width={250} height={250} viewBox="-125 -125 250 250">
    <path d="M-62 -58Q-30 -86 0 -64Q30 -86 62 -58Q86 -26 62 26Q54 88 34 90Q16 90 12 46Q0 28 -12 46Q-16 90 -34 90Q-54 88 -62 26Q-86 -26 -62 -58Z" fill="#FFF7E8" />
    <circle cx={-24} cy={-16} r={7} fill={color.bg} /><circle cx={24} cy={-16} r={7} fill={color.bg} />
    <path d="M-16 8Q0 24 16 8" stroke={color.bg} strokeWidth={7} fill="none" strokeLinecap="round" />
    <path d="M-86 -14Q-92 -106 0 -106Q92 -106 86 -14" stroke={color.bg} strokeWidth={15} fill="none" />
    <rect x={-106} y={-30} width={32} height={62} rx={14} fill={color.bg} /><rect x={74} y={-30} width={32} height={62} rx={14} fill={color.bg} />
  </svg>
);

const Landlord: React.FC = () => (
  <svg width={190} height={190} viewBox="-95 -95 190 190" style={{ borderRadius: 95, background: "#FDE7BF" }}>
    <path d="M-78 95V84Q-78 46 -30 44H30Q78 46 78 84V95Z" fill={color.bg} />
    <path d="M-14 44L0 74L14 44Z" fill="#FFF7E8" /><path d="M-5 56H5L9 95H-9Z" fill={color.human} />
    <path d="M-41 -18Q-41 -56 0 -56Q41 -56 41 -18Q41 38 0 40Q-41 38 -41 -18Z" fill="#E0AC69" />
    <path d="M-43 -20Q-46 -66 4 -66Q50 -62 42 -18Q30 -46 -10 -44Q-34 -42 -43 -20Z" fill="#7A4A10" />
    <path d="M-39 -20H39V-8Q31 6 16 4L4 -11H-4L-16 4Q-31 6 -39 -8Z" fill={color.bg} />
    <path d="M-12 18Q4 28 18 14" stroke={color.bg} strokeWidth={5} fill="none" strokeLinecap="round" />
  </svg>
);

/** h2: two profiles nobody asked for. */
const Neighbours: React.FC = () => {
  const beat = useBeat("h2");
  const post = beat.at("personal");
  return (
    <>
      <Pop beat={beat} at={beat.at("dentist")} x={544} y={448} w={724} h={560} from="left" sfx="impact" volume={0.55} rotate={-2}>
        <Panel tone="human" glow={0.35} style={{ padding: 40 }}>
          <div style={{ display: "flex", gap: 34 }}>
            <div style={{ width: 270, height: 270, borderRadius: 24, background: color.human, display: "grid", placeItems: "center" }}><Tooth /></div>
            <div style={{ paddingTop: 8 }}>
              <Label tone="human" size={29}>Your dentist</Label>
              <div style={{ ...headline, fontSize: 72, marginTop: 16 }}>The Molar<br />Truth</div>
              <div style={{ fontFamily: font.sans, fontWeight: 550, fontSize: 30, color: color.muted, marginTop: 18 }}>Ep. 47: Floss or loss</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 24, marginTop: 44 }}>
            <div style={{ width: 84, height: 84, borderRadius: 42, background: color.human, display: "grid", placeItems: "center" }}><Play size={42} fill={color.bg} color={color.bg} /></div>
            <svg width={530} height={100}>
              {times(35, (i) => {
                const height = 12 + 76 * Math.abs(Math.sin(beat.t / 4.5 + i * 0.9) * Math.sin(i * 0.47 + beat.t / 17));
                return <rect key={i} x={i * 15} y={50 - height / 2} width={8} height={height} rx={4} fill={i * 15 < 90 + beat.t * 1.6 ? color.human : color.line} />;
              })}
            </svg>
          </div>
        </Panel>
      </Pop>
      <Pop beat={beat} at={beat.at("landlord")} x={1376} y={448} w={724} h={560} from="right" sfx="impact" volume={0.55} rotate={2}>
        <Panel tone="human" glow={0.35} style={{ overflow: "hidden" }}>
          <div style={{ height: 128, background: `repeating-linear-gradient(115deg, ${color.humanDim} 0 34px, ${color.humanDeep} 34px 68px)` }} />
          <div style={{ padding: "0 40px" }}>
            <div style={{ display: "flex", gap: 28, alignItems: "flex-end", marginTop: -76 }}>
              <div style={{ border: `8px solid ${color.panel}`, borderRadius: 110, height: 190 }}><Landlord /></div>
              <Label tone="human" size={29} style={{ paddingBottom: 14 }}>Your landlord</Label>
            </div>
            <div style={{ ...headline, fontSize: 45, marginTop: 20, whiteSpace: "nowrap" }}>Visionary. Thought leader.</div>
            <div style={{ fontFamily: font.sans, fontWeight: 600, fontSize: 38, lineHeight: 1.32, color: "#D6DFEC", marginTop: 26, opacity: ramp(beat.t, [post, post + 8]) }}>
              “I raised the rent. Here’s what it<br />taught me about leadership.”
            </div>
          </div>
        </Panel>
      </Pop>
    </>
  );
};

/** h3: thirty thumbnails, thirty people who are not there. */
const Calendar: React.FC = () => {
  const beat = useBeat("h3");
  const fill = beat.at("30") - 4;
  const gone = beat.at("without");
  const none = beat.at("single");
  const posted = clamp01((beat.t - fill) / 40);
  return (
    <>
      {times(8, (i) => <Sfx key={i} name="click" at={beat.from + fill + i * 5} volume={0.7} />)}
      <Sfx name="whoosh" at={beat.from + gone - 2} />
      <At x={500} y={306} w={620}>
        <Label size={34} style={{ marginBottom: 6 }}>Your competitor, this month</Label>
        <div style={{ ...headline, fontSize: 250, lineHeight: 0.95 }}><Count value={30} progress={posted} /></div>
        <div style={{ ...headline, fontSize: 84 }}>videos</div>
      </At>
      <Pop beat={beat} at={none} x={500} y={650} w={620} sfx="impact" volume={0.6} feel="slam">
        <div style={{ ...headline, fontSize: 84, color: color.human, whiteSpace: "nowrap" }}>0 with them in it</div>
      </Pop>
      <svg width={WIDTH} height={HEIGHT} style={{ position: "absolute" }}>
        {times(30, (i) => {
          const land = enter(beat.t, fill + i * 1.3, "bouncy");
          const x = 846 + (i % 6) * 150;
          const y = 118 + Math.floor(i / 6) * 146;
          const away = clamp01((beat.t - gone - (i % 6) * 1.6 - Math.floor(i / 6) * 1.6) / 9);
          return (
            <g key={i} transform={`translate(${x + 70},${y + 62}) scale(${lerp(0.5, 1, land)})`}>
              <rect x={-70} y={-62} width={140} height={124} rx={13} fill={color.panel} stroke={color.line} strokeWidth={3} />
              <g opacity={clamp01(land * 2)}>
                <rect x={-70} y={-62} width={140} height={124} rx={13} fill={["#28507A", "#1E6A92", "#2B5F8F"][i % 3]} />
                <Bust x={8} y={62} size={104} tint="#E8F4FC" opacity={1 - away} />
                {away > 0 ? <Bust x={8} y={58} size={104} hollow tint="#BCE6FB" opacity={away} /> : null}
                <rect x={-58} y={-51} width={34} height={22} rx={5} fill={color.bg} opacity={0.6} />
                <path d="M-46 -46L-36 -40L-46 -34Z" fill="#FFF" />
              </g>
            </g>
          );
        })}
      </svg>
    </>
  );
};

const prospectors = crowd(6, "gold");
const herd = crowd(64, "herd");

/** h4: a gold rush, then everybody at once. */
const Rush: React.FC = () => {
  const beat = useBeat("h4");
  const gold = beat.at("gold");
  const hit = beat.at("stampede");
  const flood = clamp01((beat.t - hit + 4) / 14);
  const knocked = ramp(beat.t, [hit - 4, hit + 11], [0, 1], ease.out);
  const travel = beat.t * 15;
  return (
    <>
      <Sfx name="pop" at={beat.from + gold - 2} volume={1.4} />
      <Sfx name="riser" at={beat.from + hit - 72} />
      <Sfx name="impact" at={beat.from + hit} volume={1.35} />
      <svg width={WIDTH} height={HEIGHT} style={{ position: "absolute", overflow: "visible" }}>
        <rect x={-300} y={706} width={WIDTH + 600} height={700} fill="#0B1326" />
        <path d={`M-300 706H${WIDTH + 300}`} stroke={color.line} strokeWidth={4} />
        <Stampede people={prospectors} travel={travel * 0.8} phase={beat.t * 0.42} ground={[770, 940]} height={[210, 290]} prop="shovel" propTint={color.human} tint={() => "#D8E1EE"} />
        {flood > 0 ? (
          <g transform={`translate(${(flood - 1) * 2100},0)`}>
            <Stampede people={herd} travel={travel * 1.5} phase={beat.t * 0.5} ground={[716, 1040]} height={[180, 380]} />
          </g>
        ) : null}
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 120 }}>
        {beat.t < beat.at("It's") - 4 ? (
          <Spoken beat="h4" words={[0, 4]} size={92} />
        ) : (
          <Spoken beat="h4" words={[6, 12]} size={92} />
        )}
        <div style={{ position: "relative", height: 330, width: WIDTH, marginTop: 18 }}>
          <div style={{ position: "absolute", inset: 0, display: "flex", justifyContent: "center", transform: `translate(${knocked * 1500}px, ${knocked * -260 + knocked * knocked * 420}px) rotate(${knocked * 48}deg)`, opacity: beat.t >= gold - 3 ? 1 - ramp(beat.t, [hit + 3, hit + 10]) : 0 }}>
            <Slam t={beat.t} at={gold - 3} size={262} tone="human">Gold rush</Slam>
          </div>
          <div style={{ position: "absolute", inset: 0, display: "flex", justifyContent: "center", transform: `translateX(${(1 - enter(beat.t, hit - 5, "slam")) * -1500}px)`, opacity: beat.t >= hit - 5 ? 1 : 0 }}>
            <div style={{ ...headline, fontSize: 330, letterSpacing: "-0.05em" }}>Stampede</div>
          </div>
        </div>
      </AbsoluteFill>
    </>
  );
};

/** h5: freeze, and look at what they are running towards. */
const Glimpse: React.FC = () => {
  const beat = useBeat("h5");
  const push = ramp(beat.t, [2, beat.length + 6], [0, 1], ease.inOut);
  const real = enter(beat.t, beat.at("real") - 4, "smooth");
  return (
    <>
      <Sfx name="chime" at={beat.from + beat.at("real") - 2} volume={0.6} />
      <Avenue
        frame={12}
        dolly={push * 4150}
        people={44}
        peopleMoving={0}
        gait="run"
        horizon={540}
        depth={10}
        shop={(i, side) => ({ tone: "machine", lit: 0.04 + between(`dim${i}${side}`, 0, 0.16) })}
        end={{
          distance: 4700,
          tone: "human",
          lit: lerp(0.62, 1, real),
          // Too far away to make out yet: the person the whole video is about.
          inside: <g opacity={0.32}><Silhouette /></g>,
        }}
      />
    </>
  );
};

const Silhouette: React.FC = () => (
  <g fill={color.humanDeep} transform="translate(120,-46)">
    <circle cy={-196} r={46} />
    <path d="M-84 0V-86Q-84 -140 -30 -140H30Q84 -140 84 -86V0Z" />
  </g>
);

const PROMISES: { word: string; icon: LucideIcon; title: [string, string] }[] = [
  { word: "saw", icon: Eye, title: ["What they", "saw"] },
  { word: "waste", icon: Trash2, title: ["Why most", "waste it"] },
  { word: "test", icon: Timer, title: ["The 10-second", "test"] },
];

/** h6: three promises, three panes of the same window. */
const Promises: React.FC = () => {
  const beat = useBeat("h6");
  return (
    <>
      {PROMISES.map(({ word, icon: Glyph, title }, i) => {
        const at = beat.at(word) - 3;
        const lit = enter(beat.t, at, "snappy");
        const build = enter(beat.t, -6 + i * 4, "smooth");
        return (
          <At key={word} x={478 + i * 482} y={440} w={462} h={640} scale={lerp(0.92, 1, build) * (1 + 0.025 * flash(beat.t, at, 12))} opacity={build}>
            <Sfx name={i === 2 ? "chime" : "pop"} at={beat.from + at} volume={i === 2 ? 0.9 : 1.4} />
            <div
              style={{
                height: "100%",
                boxSizing: "border-box",
                border: `10px solid ${lit > 0.4 ? "#FFE3A8" : color.line}`,
                borderRadius: 14,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 46,
                background: lit > 0.4 ? `linear-gradient(180deg, #FFB731, ${color.human} 45%, #D98206)` : color.bgDeep,
                boxShadow: `0 0 ${lit * 110}px ${color.human}66`,
              }}
            >
              <Glyph size={168} strokeWidth={1.9} color={lit > 0.4 ? color.bg : color.line} />
              <div style={{ ...headline, fontSize: 57, textAlign: "center", color: lit > 0.4 ? color.bg : color.faint, opacity: lerp(0.7, 1, lit) }}>
                {title[0]}<br />{title[1]}
              </div>
            </div>
          </At>
        );
      })}
    </>
  );
};

export const HookScene: React.FC = () => {
  const h2 = useBeat("h2");
  const h3 = useBeat("h3");
  const h4 = useBeat("h4");
  const h6 = useBeat("h6");
  return (
    <CameraRig
      background={<Background tone="human" second="machine" light={0.9} />}
      moves={[
        { at: h2.from + h2.at("landlord") + 12, zoom: 1.05, over: 60 },
        { at: h3.from - 8, zoom: 1, feel: "punch" },
        { at: h3.from + h3.at("without"), zoom: 1.025, over: 60 },
        { at: h4.from - 6, zoom: 1, feel: "punch" },
        { at: h6.from, zoom: 1.03, over: 160 },
      ]}
      hits={[
        { at: h2.from + h2.at("dentist"), size: 8 },
        { at: h2.from + h2.at("landlord"), size: 8 },
        { at: h4.from + h4.at("stampede"), size: 26 },
      ]}
    >
      <Shot from="h1" to="h2" enter="cut" exit="zoom"><Wall /></Shot>
      <Shot from="h2" to="h3" enter="cut" exit="up"><Neighbours /></Shot>
      <Shot from="h3" to="h4" enter="up" exit="left" whoosh><Calendar /></Shot>
      <Shot from="h4" to="h5" enter="right" exit="cut"><Rush /></Shot>
      <Shot from="h5" to="h6" enter="cut" exit="zoom" whoosh><Glimpse /></Shot>
      <Shot from="h6" enter="zoom"><Promises /></Shot>
    </CameraRig>
  );
};

