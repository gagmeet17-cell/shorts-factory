<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Dynamic Lyrics Architecture

- `/dynamic-lyrics` is an additive premium workflow; preserve the existing classic Shorts upload/analyze/render path.
- Core code lives in `src/features/dynamicLyrics/`.
- `engine/` analyzes word timing, line grouping, confidence, rhythm/flow, fast rap layout, impact words, and animation plans.
- `services/` wraps FFmpeg, WhisperX, subtitle export, report output, and Remotion rendering helpers.
- `render/` contains Remotion React components for lyric overlays.
- `presets/` contains JSON style presets.
- Use FFmpeg locally through the existing `src/lib/ffmpeg.ts` helpers and validate paths with `src/lib/paths.ts`.
- WhisperX can be configured with `WHISPERX_COMMAND`; missing WhisperX must produce a clear error. Estimated timing is only for development and must be visibly marked.
- Remotion packages are pinned together. Render animation logic must be reusable and driven by Remotion frames, not CSS animations.
- Dynamic Lyrics output files live under `exports/{videoId}/dynamic-lyrics/`.
