# Shorts Factory

Shorts Factory is a local-first Next.js app for turning one uploaded video into vertical 9:16 MP4 Shorts. It analyzes the source video for loudness, sudden energy jumps, bass impact, and scene changes, then creates clips around the strongest moments.

## Install

```bash
npm install
```

On Windows PowerShell, if `npm` is blocked by script policy, use:

```bash
npm.cmd install
```

## FFmpeg Requirement

The app uses FFmpeg for audio/video analysis, trimming, cropping, text overlays, and MP4 export.

By default, the project uses local binaries from:

- `ffmpeg-static`
- `ffprobe-static`

You do not need a system FFmpeg install for the MVP. Power users can override the binaries with:

```bash
FFMPEG_PATH=/path/to/ffmpeg FFPROBE_PATH=/path/to/ffprobe npm run dev
```

## Local Whisper Captions

Shorts Factory can transcribe uploaded videos locally with OpenAI Whisper. This
workspace is currently set up with:

- Python virtual environment: `.venv/`
- Whisper model: `models/whisper/base.pt`

If you need to recreate that setup, run:

```bash
npm run setup:whisper
```

The app uses the project-local `.venv` Whisper command by default. Power users can
override it with:

```bash
WHISPER_COMMAND=/path/to/whisper WHISPER_MODEL=base WHISPER_MODEL_DIR=/path/to/models npm run dev
```

On the results page, click **Transcribe with Local Whisper**, then enable
**Burn captions into rendered Shorts** if you want subtitles baked into the MP4s.
Transcripts and subtitle files are saved under:

```text
exports/{videoId}/captions.json
exports/{videoId}/transcription/
```

## HyperFrames

HyperFrames is prepared as an optional overlay/template path, but the MVP render path is FFmpeg so the app works reliably.

Official setup commonly uses:

```bash
npx skills add heygen-com/hyperframes
npx hyperframes doctor
```

If HyperFrames is unstable or unavailable, Shorts Factory still generates MP4s with FFmpeg-based overlays. The adapter lives in `src/lib/hyperframes.ts`, and reusable HTML template drafts live in `src/templates`.

## Run

```bash
npm run dev
```

Open the local URL shown by Next.js, usually:

```text
http://localhost:3000
```

Production commands:

```bash
npm run build
npm run start
```

Desktop EXE packaging:

```bash
npm run package:win
```

The packaged Windows app is written to:

```text
dist/Shorts-Factory-0.1.0.exe
```

The EXE opens Shorts Factory in a desktop window and runs the required Next.js API routes locally inside the app. It does not use cloud hosting. Desktop uploads and exports are stored in the app user-data folder instead of the install folder.

Checks:

```bash
npm run check
```

## How to Use

1. Upload one video file.
2. Optionally upload a cover image.
3. Optionally upload extra images or videos for future editing/B-roll use.
4. Choose how many Shorts to create: 1, 3, 5, or 10.
5. Choose the desired Short/song length.
6. Choose the beat/audio preview length.
7. Choose Short types.
8. Pick a style and viral strength.
9. Click **Create Shorts**.
10. Review detected moments on the results page.
11. Listen to preloaded audio previews and select or skip moments.
12. Optionally transcribe with Local Whisper and toggle caption burn-in.
13. Render selected Shorts.
14. Preview and download each MP4.

If a cover image is uploaded, the renderer uses it as a brief intro overlay at the start of each generated Short. Extra uploaded images/videos are stored locally with the source upload metadata so the editing pipeline can use them in later passes.

Shorts Factory does not automatically alter, boost, or replace the uploaded source audio. If the source audio is silent, generated Shorts will also be silent unless you add a replacement audio file in the results page.

## Dynamic Lyrics

Open `/dynamic-lyrics` or use the **Open Dynamic Lyrics** button on the home page.

The Dynamic Lyrics system adds two local-first modes:

- **Enhanced Video with Dynamic Lyrics**: upload a full video, paste lyrics, choose aspect ratio and enhancement toggles, preview timing confidence, and export enhanced MP4 plus subtitle/timing/report files.
- **Shorts Conversion with Dynamic Lyrics**: upload a full video or song, paste lyrics, choose count/duration/clip type, and export 9:16 lyric Shorts plus reports.

Dynamic Lyrics uses FFmpeg for clean 48kHz WAV extraction, trimming, crop/reframe, normalization, and MP4 output; WhisperX for accurate word-level timing when installed; Remotion + React + TypeScript for reusable animated lyric layers; and the Lyric Intelligence Engine in `src/features/dynamicLyrics/engine/`.

Install WhisperX separately in your Python environment, or set:

```bash
WHISPERX_COMMAND=/path/to/whisperx npm run dev
```

If WhisperX is missing, the app shows a recovery error. Development-only estimated timing can be enabled with:

```bash
DYNAMIC_LYRICS_ALLOW_ESTIMATED=1 npm run dev
```

Estimated timing is never presented as accurate.

Dynamic Lyrics command helpers:

```bash
npm run dynamic-lyrics:timing
npm run dynamic-lyrics:enhance
npm run dynamic-lyrics:shorts
npm run dynamic-lyrics:render
npm run subtitles
```

Generated files are saved under:

```text
exports/{videoId}/dynamic-lyrics/
exports/{videoId}/dynamic-lyrics/timing/word_timing.json
exports/{videoId}/dynamic-lyrics/subtitles/lyrics.srt
exports/{videoId}/dynamic-lyrics/subtitles/lyrics.ass
exports/{videoId}/dynamic-lyrics/enhanced/
exports/{videoId}/dynamic-lyrics/shorts/
```

## How Detection Works

The analyzer is heuristic and local. It does not make random clips.

It scores 0.5 second audio windows using:

- RMS/loudness energy
- sudden energy increase from the previous window
- simple low-frequency bass impact
- FFmpeg scene-change detection
- optional motion placeholder derived from scene activity

Highlights are sorted by score, de-duplicated so they do not cluster around the same moment, and saved to:

```text
exports/{videoId}/analysis.json
```

The results page also preloads an audio preview for every detected highlight. The preview length comes from the upload page setting. Cached preview files are saved to:

```text
exports/{videoId}/previews/
```

## Exports

Uploaded source files are saved under:

```text
uploads/{videoId}/
uploads/{videoId}/cover.{ext}
uploads/{videoId}/assets/
```

Generated files are saved under:

```text
exports/{videoId}/
exports/{videoId}/shorts/
```

The app never overwrites uploaded source files.

## Troubleshooting

**PowerShell blocks npm**

Use `npm.cmd` instead of `npm`.

**Upload works but analysis fails**

Run `npm install` again so `ffmpeg-static` and `ffprobe-static` are present.

**Render is slow**

Large videos take time because analysis and MP4 export are local CPU work. Try shorter source files for the MVP.

**Some clips are not perfect**

The MVP uses signal-based heuristics, not a full ML editor. The results page lets you skip weaker detected moments before rendering.
