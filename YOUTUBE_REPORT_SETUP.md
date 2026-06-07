# YouTube Daily Report Setup

This repo can generate a daily YouTube account report from the official YouTube Data API and YouTube Analytics API.

## 1. Create Google OAuth credentials

1. Open Google Cloud Console.
2. Create or choose a project.
3. Enable these APIs:
   - YouTube Data API v3
   - YouTube Analytics API
4. Create an OAuth client ID for a desktop or installed app.
5. Add these values to `.env.local`:

```txt
YOUTUBE_CLIENT_ID=your-google-oauth-client-id
YOUTUBE_CLIENT_SECRET=your-google-oauth-client-secret
YOUTUBE_REPORT_DAYS=28
YOUTUBE_REPORT_VIDEO_LIMIT=25
```

Optional, only if the Google login owns more than one channel:

```txt
YOUTUBE_CHANNEL_ID=your-channel-id
```

## 2. Authorize the YouTube account

```bash
npm run youtube:auth
```

Sign in with the Google account that owns or manages the YouTube channel. The script saves a refresh token to `config/youtube-token.json`, which is ignored by git.

## 3. Generate a report

```bash
npm run youtube:report
```

Reports are written to:

- `exports/youtube-reports/latest.md`
- `exports/youtube-reports/YYYY-MM-DD.md`

## 4. Daily Codex automation

The Codex automation should run `npm run youtube:report` in this workspace every morning, then summarize `exports/youtube-reports/latest.md` with creator-growth recommendations.
