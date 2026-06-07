# Shorts Factory Instructions

- Keep the app simple and local-first.
- No auth, no cloud, no database in the MVP.
- Never overwrite uploaded source files.
- Only write generated files inside `/exports`.
- Validate file paths before reading or writing local media.
- Use clear errors that help beginners recover.
- Avoid duplicate logic across API routes and helpers.
- Keep templates reusable.
- Keep the UI minimal and beginner-friendly.
- Do not add unnecessary dependencies.
- Prioritize a working MVP over perfect AI.

## Dynamic Lyrics

- The premium Dynamic Lyrics experience lives at `/dynamic-lyrics` and must not replace the classic Shorts flow.
- Keep all Dynamic Lyrics business logic inside `src/features/dynamicLyrics`; UI components should call API routes and avoid server-only media work.
- Generated Dynamic Lyrics files belong under `exports/{videoId}/dynamic-lyrics/`.
- WhisperX is the accurate timing path. Estimated timing is development-only and must always be marked as estimated.
- FFmpeg handles local audio extraction, 48kHz WAV conversion, trimming, crop/reframe, enhancement filters, normalization, and MP4 output.
- Remotion lyric animations must use frame-driven timing from `useCurrentFrame`; do not use CSS animation or transitions for render-critical movement.
- Use `npm run dynamic-lyrics:timing`, `npm run dynamic-lyrics:enhance`, `npm run dynamic-lyrics:shorts`, `npm run dynamic-lyrics:render`, and `npm run subtitles` for local smoke commands.
- Run `npm run test`, `npm run lint`, and `npm run build` before considering the feature deployable.
