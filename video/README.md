# The AI Content Stampede

A 7-minute explainer, built entirely in code with [Remotion](https://www.remotion.dev): why is everyone rushing to build a social media presence with AI?

1920x1080, 30 fps, 12,600 frames. The narration, sound effects, music, captions and every drawing are generated from this folder. Nothing is stock footage.

## Quick start

You need Node 20.12 or newer, Python 3.10 or newer, and ffmpeg 4.2 or newer.

```bash
cd video
npm install
npm run studio          # preview and scrub in the browser
npm run render          # full video to out/video.mp4
npm run normalize       # brings it to -14 LUFS as out/video-14lufs.mp4
```

The voiceover, effects and music are already in `public/audio`, so rendering works straight away.

`npm run render` is short for:

```bash
npx remotion render Video out/video.mp4 --codec=h264 --crf=18
```

## Change the script

1. Edit `src/script/videoScript.ts`. The markup is explained at the top of the file.
2. `npm run setup:audio` once, to install the Python tools into `.venv`.
3. `npm run audio` speaks the script, measures it, writes `src/script/timings.json` and composes the music to match.
4. `npm run check` tests the length, the timings, the pattern interrupts, the end screen and the audio levels.
5. `npm run stills` renders one frame for every line, as contact sheets in `out/stills`. It also catches any animation still waiting for a word that you removed.

Animations are tied to spoken words, not to frame numbers. When the voice changes, they move with it.

Each scene has a fixed time window. The pipeline stretches the pauses first, then the speaking rate, and tells you if there are too many words to fit.

## Choose a voice

Copy `.env.example` to `.env`. The first of these that is available is used:

| Engine | Needs | Word timings |
| --- | --- | --- |
| ElevenLabs | `ELEVENLABS_API_KEY` | from the API |
| OpenAI | `OPENAI_API_KEY` | from a Whisper pass over each line |
| edge-tts | internet access | from the engine |
| Piper | one 120 MB download, then works offline | estimated |

Force one with `npm run audio -- --provider=piper`. Finished lines are cached in `.cache/tts`, so running it again only pays for lines that changed.

The voice in this repository is edge-tts, an unofficial client for the voices in Microsoft Edge. It comes with no commercial licence, so switch to a voice you have the rights to before you publish on a monetised channel.

## Replace the sound

- **Music:** put your own `.mp3`, `.wav` or `.m4a` in `public/audio/music` and run `npm run audio -- --only=music`. Your file replaces the generated bed.
- **Effects:** swap any file in `public/audio/sfx`, keeping its name.
- **Levels:** `src/audio/manifest.ts`. The bed sits 22 dB under the voice, rises to 13 dB under it in gaps, and to 9 dB on the end screen.

## End screen

The last 17 seconds hold empty dashed frames for YouTube's own elements. Place the real ones here in YouTube Studio, in 1920x1080 pixels:

| Element | Left | Top | Size |
| --- | --- | --- | --- |
| Video, "Next video" | 144 | 132 | 560 x 315 |
| Subscribe | 850 | 128 | 220 x 220 |
| Video, "Recommended" | 1216 | 132 | 560 x 315 |

Start them at 6:43 or later.

## Loudness

`npm run normalize` applies one gain to the whole mix, limits true peaks, copies the picture untouched, and measures the result. To check any file by hand:

```bash
ffmpeg -hide_banner -nostdin -i out/video-14lufs.mp4 -vn -af ebur128=peak=true:framelog=verbose -f null -
```

## Chapters for the description

```
0:00 Why can't you tell them apart?
0:30 The prize and the odds
1:00 The Street
2:30 The Machine
4:15 The Trap
5:45 The Swap Test
6:30 So why is everyone running?
```

## Where things are

```
src/script/       narration, sources and measured timings
src/scenes/       one file per scene, in order of appearance
src/components/   camera, captions, type, diagrams, art, end screen
src/audio/        ducking, levels, and the generators for voice, effects and music
scripts/          audio, checks, stills and loudness
```

Every figure in the narration has its source, link and original wording in `src/script/sources.ts`.

## Licences

- Remotion is free for individuals, non-profits and companies of up to 3 people. Larger companies need a [licence](https://www.remotion.dev/license).
- Inter and JetBrains Mono are under the SIL Open Font License, included in `public/fonts/OFL.txt`.
