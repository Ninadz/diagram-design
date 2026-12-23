import { z } from "zod";
import { SOURCES, type SourceId } from "./sources";

/**
 * The full narration, scene by scene.
 *
 * This file is the single source of truth: `npm run audio` reads it to make the
 * voiceover and `timings.json`, and the scenes read those timings back.
 *
 * Markup inside `text`:
 *   *word*              emphasised in the captions
 *   {spoken|shown}      the voice says "spoken", the captions show "shown"
 *
 * The analogy that carries the video: a social presence is a shop window on the
 * busiest street in the world. Two colours carry the argument the whole way
 * through: cyan is the machine, amber is the human.
 */

/** What changes on screen at the start of a beat, for the pacing check. */
const interruptSchema = z.enum([
  "camera", // zoom shift, whip pan, punch in
  "layout", // the whole composition is replaced
  "diagram", // B-roll or diagram swap
  "kinetic", // full-screen typography
  "hit", // a sound effect lands with a visual slam
]);

const beatSchema = z.object({
  id: z.string().regex(/^[a-z]\d{1,2}$/),
  text: z.string().min(1),
  /** [ON SCREEN] direction. */
  visual: z.string().min(1),
  interrupt: interruptSchema.optional(),
  /** Relative length of the pause after this beat. 1 is a normal breath. */
  pause: z.number().min(0).max(6).default(1),
  /** Off when the narration itself is already the on-screen typography. */
  captions: z.boolean().default(true),
  sources: z
    .array(z.string().refine((s): s is SourceId => s in SOURCES))
    .default([]),
});

const sceneSchema = z.object({
  id: z.enum(["hook", "setup", "street", "machine", "trap", "swap", "outro"]),
  title: z.string(),
  /** Set on the four numbered chapters only. */
  chapter: z.number().int().optional(),
  /** Target window in seconds. The audio pipeline fits the voice to it. */
  window: z.tuple([z.number(), z.number()]),
  /** Silence before the first word, in seconds. Chapters need it for the card. */
  lead: z.number(),
  /** Minimum silence after the last word, in seconds. */
  tail: z.number(),
  /** Where to start fitting from, as a speaking-rate offset in percent. The
   *  pipeline prints the pace it settled on; copy it here to save a pass. */
  rate: z.number().default(0),
  beats: z.array(beatSchema).min(1),
});

export type SceneScript = z.infer<typeof sceneSchema>;
export type BeatScript = z.infer<typeof beatSchema>;
export type SceneId = SceneScript["id"];
export type InterruptKind = z.infer<typeof interruptSchema>;

const scriptSchema = z.object({
  title: z.string(),
  question: z.string(),
  callToAction: z.object({
    subscribe: z.string(),
    nextVideo: z.string(),
    recommended: z.string(),
  }),
  scenes: z.array(sceneSchema).length(7),
});

export const videoScript = scriptSchema.parse({
  title: "The AI Content Stampede",
  question: "Why is everyone running?",
  callToAction: {
    subscribe: "Subscribe",
    nextVideo: "Next video",
    recommended: "Recommended",
  },
  scenes: [
    // ───────────────────────────────────────────────────────── 0:00 – 0:30
    {
      id: "hook",
      title: "The Hook",
      window: [0, 30],
      lead: 0.2,
      tail: 0.35,
      rate: -10,
      beats: [
        {
          id: "h1",
          text: "Everyone is using AI to *stand* *out* online. So why can't you tell any of them *apart?*",
          visual:
            "A wall of wildly different profile cards. A cyan scan line sweeps through and every card becomes the same card.",
          interrupt: "kinetic",
          captions: false,
        },
        {
          id: "h2",
          text: "Your *dentist* has a podcast. Your *landlord* has a personal brand.",
          visual:
            "Two absurd profiles slam in: a dentist's podcast with a live waveform, a landlord who is now a thought leader.",
          interrupt: "layout",
        },
        {
          id: "h3",
          text: "And your *competitor* posted {thirty videos|*30* *videos*} this month, without appearing in a *single* one.",
          visual:
            "Pattern interrupt: the screen flips to a calendar and 30 thumbnails fire in. Then the people in them turn out to be empty outlines.",
          interrupt: "layout",
        },
        {
          id: "h4",
          text: "It looks like a *gold* *rush.* It's starting to feel like a *stampede.*",
          visual:
            "A few runners with shovels, then far too many. GOLD RUSH is knocked off screen by STAMPEDE.",
          interrupt: "hit",
          captions: false,
        },
        {
          id: "h5",
          text: "But the people running have spotted something *real.*",
          visual:
            "The crowd freezes. The camera pushes past it to one lit window at the end of the street.",
          interrupt: "camera",
        },
        {
          id: "h6",
          text: "By the end of this, you'll know what they *saw,* why most of them will *waste* it, and a {ten-second|10-second} *test* so you don't.",
          visual: "Three panes light up, one per promise.",
          interrupt: "diagram",
        },
      ],
    },

    // ───────────────────────────────────────────────────────── 0:30 – 1:00
    {
      id: "setup",
      title: "The Stakes",
      window: [30, 60],
      lead: 0.45,
      tail: 0.4,
      rate: 3,
      beats: [
        {
          id: "s1",
          text: "Start with the *prize.* Goldman Sachs says the creator economy could hit {four hundred and eighty billion dollars|*$480* *billion*} by 2027.",
          visual:
            "A trophy, lit from behind. It shrinks into the heading of two bars, $250B and $480B, beside a counting hero number.",
          interrupt: "diagram",
          sources: ["goldman"],
        },
        {
          id: "s2",
          text: "And the tools *work.* {Eighty-seven percent|*87%*} of creators who use AI told Adobe it sped up their growth.",
          visual: "One hundred dots. Eighty-seven light up in cyan.",
          interrupt: "diagram",
          sources: ["adobe"],
        },
        {
          id: "s3",
          text: "Now look at the *odds.* Only about {four percent|*4%*} of creators make more than {a hundred thousand dollars|$100,000} a year.",
          visual: "The same hundred dots go dark. Four stay lit, in amber.",
          interrupt: "hit",
          sources: ["goldman"],
        },
        {
          id: "s4",
          text: "So why would *everyone* start *running,* all at once, at odds like that?",
          visual:
            "The title question, full screen, with runners streaming behind the letters.",
          interrupt: "kinetic",
          captions: false,
        },
        {
          id: "s5",
          text: "To answer that, you need to see three things: a *street,* a *machine,* and a *trap.*",
          visual: "Three numbered stops on a road. Each one turns over into its icon as it is named.",
          interrupt: "layout",
        },
      ],
    },

    // ───────────────────────────────────────────────────────── 1:00 – 2:30
    {
      id: "street",
      title: "The Street",
      chapter: 1,
      window: [60, 150],
      lead: 1.75,
      tail: 0.5,
      rate: -6,
      beats: [
        {
          id: "a1",
          text: "Picture the busiest *street* in the world. Billions of people walk down it every day. We call it the *feed.*",
          visual:
            "The street rolls in at dusk, crowds passing lit windows. A street sign swings down: THE FEED.",
          interrupt: "camera",
        },
        {
          id: "a2",
          text: "A social media presence is your shop *window* on that street. People glance in, and decide in a heartbeat: walk *on,* or walk *in.*",
          visual:
            "Push in on a bakery window. One passer-by walks on. The next walks in.",
          interrupt: "camera",
        },
        {
          id: "a3",
          text: "And unlike a real window, this one is open all *night,* in every city at once. Before anyone *hires* you, *books* you, or *buys* from you, they look through it.",
          visual:
            "Day flips to night around the window. Three visitors arrive with a briefcase, a calendar and a shopping bag.",
          interrupt: "diagram",
        },
        {
          id: "a4",
          text: "For years, two *locks* kept most of us out.",
          visual: "A shutter slams down over the window. Two padlocks land on it.",
          interrupt: "hit",
          pause: 1.3,
        },
        {
          id: "a5",
          text: "The first lock was *location.* Your window only faced people who already *knew* you. No followers, no foot traffic.",
          visual:
            "A network map: five followers are linked to you, everyone else is grey and unreachable.",
          interrupt: "diagram",
        },
        {
          id: "a6",
          text: "Then the feeds started recommending *strangers.* TikTok says it outright: follower count is *not* a *direct* *factor* in what gets recommended.",
          visual:
            "TikTok's own sentence as a pull quote, while links shoot out from you to the strangers.",
          interrupt: "diagram",
          sources: ["tiktok"],
        },
        {
          id: "a7",
          text: "So a baker with *zero* followers can wake up in front of a *million* people.",
          visual:
            "A phone drops in, playing the baker's first video. Followers: 0. Views roll up to 1,000,000.",
          interrupt: "camera",
          pause: 1.3,
        },
        {
          id: "a8",
          text: "The second lock was *rent.* One decent video meant a *camera,* a *script,* an *editor,* and most of your *weekend.*",
          visual:
            "A padlock snaps shut and shrinks into the heading. A receipt prints line by line, one item per word.",
          interrupt: "layout",
        },
        {
          id: "a9",
          text: "Then AI cut the rent to almost *nothing.* {Ninety-three percent|*93%*} of creators say it helps them make things faster.",
          visual:
            "A cyan blade slices the receipt down to a stub. A 93% meter fills beside it.",
          interrupt: "hit",
          sources: ["adobe"],
        },
        {
          id: "a10",
          text: "By the end of 2025, more than a *million* *channels* a *day* were using YouTube's AI tools.",
          visual: "Pull back over a city of tiny windows switching on.",
          interrupt: "camera",
          sources: ["youtubeLetter"],
        },
        {
          id: "a11",
          text: "Two *locks.* Both *open.* At the same *time.*",
          visual: "Both padlocks spring open on the beat and the shutter flies up.",
          interrupt: "hit",
          captions: false,
          pause: 1.4,
        },
        {
          id: "a12",
          text: "That's why it's your dentist, and your landlord, and your competitor. The best shop windows in history just opened up for almost *nothing,* and nobody wants to be the *last* one in.",
          visual:
            "The street again. Window after window lights up as people rush for the doors.",
          interrupt: "camera",
        },
      ],
    },

    // ───────────────────────────────────────────────────────── 2:30 – 4:15
    {
      id: "machine",
      title: "The Machine",
      chapter: 2,
      window: [150, 255],
      lead: 1.75,
      tail: 0.5,
      rate: -12,
      beats: [
        {
          id: "b1",
          text: "So what do you do with a nearly free window? You build a *machine* to fill it.",
          visual: "Blueprint lines draw a machine around the empty window.",
          interrupt: "diagram",
        },
        {
          id: "b2",
          text: "Here's how it runs. One *idea* goes in. Say our baker wants to explain why her sourdough keeps coming out *flat.*",
          visual:
            "A terminal types the command while the idea card drops into the hopper.",
          interrupt: "layout",
        },
        {
          id: "b3",
          text: "AI pulls the *research* and roughs out a *script.* It cleans up the audio, *cuts* the pauses, and adds the *captions.*",
          visual:
            "The flowchart lights up node by node: research, script, audio, cut, captions. The edit fills in below it.",
          interrupt: "diagram",
        },
        {
          id: "b4",
          text: "Then it *slices* that one video into shorts, a carousel, a newsletter, and a thread. One idea *in.* Ten posts *out.*",
          visual: "The last node fans out into ten cards. 1 in, 10 out.",
          interrupt: "camera",
        },
        {
          id: "b5",
          text: "It isn't hands-free. More than *half* of creators say what comes out still needs real *editing.* But it's *fast.*",
          visual:
            "An amber hand-marked edit runs over the machine's draft. 57% meter.",
          interrupt: "diagram",
          sources: ["adobe"],
        },
        {
          id: "b6",
          text: "Next, every post has to *audition.* Instagram shows a new reel to a *small* crowd first. If they stop and watch, it moves to a *bigger* crowd. Then a *bigger* one. If they don't, it quietly *disappears.*",
          visual:
            "Rings of people around one post light up outward, ring by ring. A second post gets one ring, then fades.",
          interrupt: "layout",
          sources: ["instagram"],
        },
        {
          id: "b7",
          text: "And here's the part most people miss. AI doesn't buy you *attention.* It buys you *attempts.*",
          visual:
            "Full-screen type. ATTENTION is struck through, ATTEMPTS slams in.",
          interrupt: "kinetic",
          captions: false,
          pause: 1.8,
        },
        {
          id: "b8",
          text: "Post once a week, and you get about {four|*4*} auditions a month. Run the machine, and you could get {a hundred|*100*}. And every one of them teaches you what *works.*",
          visual: "4 tickets against a wall of 100, drawn to true count.",
          interrupt: "diagram",
        },
        {
          id: "b9",
          text: "That's a real *advantage.* Right up until your competitors buy the *same* machine.",
          visual:
            "The machine duplicates again and again until the screen is full of them.",
          interrupt: "hit",
        },
        {
          id: "b10",
          text: "Because the street didn't get any longer. There are still only {twenty-four|*24*} *hours* in a day. So the posts *multiply,* the attention *doesn't,* and each post is worth a little less.",
          visual:
            "One fixed 24-hour bar is cut into 4 slices, then 16, then 64, then 256.",
          interrupt: "diagram",
        },
        {
          id: "b11",
          text: "In Through the Looking-Glass, the *Red* *Queen* tells Alice: it takes all the *running* you can do, to keep in the *same* *place.*",
          visual:
            "A runner sprints on a chessboard floor that slides backwards. The quote sets itself word by word.",
          interrupt: "layout",
          captions: false,
          sources: ["carroll"],
          pause: 1.4,
        },
        {
          id: "b12",
          text: "*That's* why everyone is running. They aren't all winning. They just can't afford to *stop* while everyone else *speeds* *up.*",
          visual:
            "The whole crowd runs in place, legs a blur, nobody moving an inch forward.",
          interrupt: "camera",
        },
      ],
    },

    // ───────────────────────────────────────────────────────── 4:15 – 5:45
    {
      id: "trap",
      title: "The Trap",
      chapter: 3,
      window: [255, 345],
      lead: 1.75,
      tail: 0.5,
      beats: [
        {
          id: "c1",
          text: "And that sets the *trap.* The biggest *myth* on this street is that whoever posts the *most,* *wins.*",
          visual: "A leaderboard sorted by volume. MYTH stamps across it.",
          interrupt: "hit",
        },
        {
          id: "c2",
          text: "In one experiment, researchers gave writers story ideas from AI. One by one, the stories got *better.* Side by side, they got more *alike.*",
          visual:
            "Forty different shapes each get a little brighter, then drift together into the same shape.",
          interrupt: "diagram",
          sources: ["doshiHauser"],
        },
        {
          id: "c3",
          text: "Now run that experiment on the whole *internet,* every day.",
          visual: "Pull back hard: the cluster is one dot in a field of clusters.",
          interrupt: "camera",
        },
        {
          id: "c4",
          text: "When the video company Kapwing opened a brand-new TikTok account, {two hundred and ninety-four|*294*} of the first {five hundred|*500*} videos were AI *slop.*",
          visual: "Five hundred cells, one per video. 294 of them fill in cyan.",
          interrupt: "layout",
          sources: ["kapwingTikTok"],
        },
        {
          id: "c5",
          text: "And the flood is only getting started. Mark Zuckerberg has told investors to expect a nearly *infinite* *universe* of personalized content.",
          visual:
            "The 500 cells become one tile in an endless zoom of identical tiles.",
          interrupt: "camera",
          sources: ["meta"],
        },
        {
          id: "c6",
          text: "People have *noticed.* Half of Gen Z say they've *blocked,* *muted,* or *unfollowed* an account because it felt like slop.",
          visual:
            "Ten people. Block, mute and unfollow are clicked, and five of them turn and leave.",
          interrupt: "diagram",
          sources: ["sprout"],
        },
        {
          id: "c7",
          text: "So have the landlords. YouTube won't pay channels whose videos feel *interchangeable.* And by early 2026, {sixteen|*16*} of the {hundred|100} biggest slop channels had been deleted or wiped. {Thirty-five million|*35* *million*} subscribers, *gone.*",
          visual:
            "The policy line, highlighted. Then a hundred windows, and sixteen of them go dark one after another.",
          interrupt: "hit",
          sources: ["youtubePolicy", "kapwingRemovals"],
        },
        {
          id: "c8",
          text: "But look at what's being punished here: *sameness.* You can use the same tools and never cross that line. Picture two *bakers.*",
          visual:
            "SAMENESS fills the screen. Someone walks up to a line with the same five tools. The line splits the screen into two shopfronts.",
          interrupt: "layout",
        },
        {
          id: "c9",
          text: "The first asks AI for {thirty|*30*} baking tips, and posts all {thirty|*30*}. So does every *other* bakery in town.",
          visual:
            "Left window: a stack of tip cards. The same stack appears in shop after shop behind it.",
          interrupt: "diagram",
        },
        {
          id: "c10",
          text: "The second films her *own* ruined loaf, and explains what went *wrong.* AI handles the cuts, the captions, and the resizing.",
          visual:
            "Right window: the baker, a collapsed loaf, a record light. Small cyan tools work around the frame.",
          interrupt: "camera",
        },
        {
          id: "c11",
          text: "Same tools. Same street. But only *one* of those windows has *somebody* *in* it.",
          visual: "Left window empties. The right one glows amber, and she waves.",
          interrupt: "camera",
          pause: 1.4,
        },
      ],
    },

    // ───────────────────────────────────────────────────────── 5:45 – 6:30
    {
      id: "swap",
      title: "The Swap Test",
      chapter: 4,
      window: [345, 390],
      lead: 1.75,
      tail: 0.6,
      rate: -10,
      beats: [
        {
          id: "d1",
          text: "Merriam-Webster's word of the year for 2025 was *slop.* For 2026, it's *agency.*",
          visual: "Two dictionary entries. SLOP turns over and becomes AGENCY.",
          interrupt: "layout",
          sources: ["merriamWebster"],
        },
        {
          id: "d2",
          text: "So here's the {ten-second|10-second} test I promised. Call it the *swap* *test.*",
          visual: "A ten-second dial winds up and starts to run.",
          interrupt: "hit",
        },
        {
          id: "d3",
          text: "Before you post, *swap* your name for a *competitor's.* If the post still *works,* it was never really *yours.*",
          visual:
            "The split-flap sign over the post flips from YOUR NAME to COMPETITOR. The post does not change at all.",
          interrupt: "diagram",
        },
        {
          id: "d4",
          text: "If it falls *apart,* because it's your *story,* your *numbers,* your *mistake,* then *post* it.",
          visual:
            "A second post. The sign flips and the post cracks to pieces. A chime, a check: post it.",
          interrupt: "hit",
        },
        {
          id: "d5",
          text: "So let the *machine* have everything that survives the swap: the research, the rough drafts, the cuts, the captions.",
          visual: "Cyan lines draw a window marked MACHINE. One job drops into each of its four panes.",
          interrupt: "layout",
        },
        {
          id: "d6",
          text: "*Keep* the three things that don't: what you *think,* what you've *done,* and how you *answer* people.",
          visual: "The window moves aside for an amber card marked YOU, and three more link to it.",
          interrupt: "diagram",
          pause: 1.6,
        },
        {
          id: "d7",
          text: "AI can build the *window.* It can't be the *person* standing in it.",
          visual:
            "THE PEAK. Cyan lines draw an empty window in the dark. A beat. The amber person steps into it and the light comes on.",
          interrupt: "kinetic",
          captions: false,
        },
      ],
    },

    // ───────────────────────────────────────────────────────── 6:30 – 7:00
    {
      id: "outro",
      title: "The Window",
      window: [390, 420],
      lead: 0.5,
      tail: 7.5,
      beats: [
        {
          id: "e1",
          text: "So, why is everyone running? The window got *cheap.* The street got *crowded.* And being *recognized* became the thing worth owning.",
          visual:
            "Three fast callbacks: the receipt stub, the packed street, the one amber window.",
          interrupt: "layout",
          pause: 0.8,
        },
        {
          id: "e2",
          text: "If this changed how you see your own feed, *subscribe.* And the next video is waiting right here.",
          visual:
            "End screen: two dashed 16:9 slots, a dashed subscribe circle, and a button that gets clicked.",
          interrupt: "layout",
          pause: 0.8,
        },
        {
          id: "e3",
          text: "Because everyone is using AI to stand *out.* Hardly anyone is *standing* in the *window.*",
          visual:
            "A long dark street of identical cyan windows, and one amber one with somebody in it. Loops to the first line.",
          captions: true,
        },
      ],
    },
  ],
} satisfies z.input<typeof scriptSchema>);

/** Every beat in order, tagged with its scene. */
export const allBeats = videoScript.scenes.flatMap((scene) =>
  scene.beats.map((beat) => ({ ...beat, sceneId: scene.id })),
);
