import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

type GoogleTokenFile = {
  token: {
    refresh_token: string;
  };
};

type Channel = {
  id: string;
  snippet: {
    title: string;
    customUrl?: string;
    publishedAt?: string;
  };
  statistics: {
    viewCount?: string;
    subscriberCount?: string;
    hiddenSubscriberCount?: boolean;
    videoCount?: string;
  };
  contentDetails: {
    relatedPlaylists: {
      uploads: string;
    };
  };
};

type Video = {
  id: string;
  snippet: {
    title: string;
    publishedAt: string;
    description?: string;
    tags?: string[];
  };
  statistics: {
    viewCount?: string;
    likeCount?: string;
    commentCount?: string;
  };
};

type AnalyticsRow = {
  videoId: string;
  views: number;
  watchMinutes: number;
  averageViewDuration: number;
  averageViewPercentage: number;
  subscribersGained: number;
  subscribersLost: number;
  likes: number;
  comments: number;
  shares: number;
};

const tokenPath = path.join(process.cwd(), "config", "youtube-token.json");
const reportDir = path.join(process.cwd(), "exports", "youtube-reports");

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}. Add it to .env.local.`);
  }

  return value;
}

function toNumber(value: string | number | undefined): number {
  if (typeof value === "number") {
    return value;
  }

  return Number(value ?? 0);
}

function formatNumber(value: string | number | undefined): string {
  return new Intl.NumberFormat("en-US").format(toNumber(value));
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) {
    return "0s";
  }

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60);
  return minutes > 0 ? `${minutes}m ${remainingSeconds}s` : `${remainingSeconds}s`;
}

function yyyyMmDd(date: Date): string {
  return date.toISOString().slice(0, 10);
}

async function refreshAccessToken(): Promise<string> {
  const clientId = requiredEnv("YOUTUBE_CLIENT_ID");
  const clientSecret = requiredEnv("YOUTUBE_CLIENT_SECRET");
  const tokenFile = JSON.parse(await readFile(tokenPath, "utf8")) as GoogleTokenFile;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: tokenFile.token.refresh_token,
    }),
  });

  if (!response.ok) {
    throw new Error(`Could not refresh YouTube token: ${response.status} ${await response.text()}`);
  }

  const token = (await response.json()) as { access_token?: string };
  if (!token.access_token) {
    throw new Error("Google token response did not include an access token.");
  }

  return token.access_token;
}

async function googleGet<T>(baseUrl: string, accessToken: string, params: Record<string, string>): Promise<T> {
  const url = new URL(baseUrl);
  url.search = new URLSearchParams(params).toString();

  const response = await fetch(url, {
    headers: { authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Google API request failed: ${response.status} ${await response.text()}`);
  }

  return response.json() as Promise<T>;
}

async function fetchChannel(accessToken: string): Promise<Channel> {
  const channelId = process.env.YOUTUBE_CHANNEL_ID;
  const params: Record<string, string> = channelId
    ? { part: "snippet,statistics,contentDetails", id: channelId }
    : { part: "snippet,statistics,contentDetails", mine: "true" };

  const data = await googleGet<{ items: Channel[] }>(
    "https://youtube.googleapis.com/youtube/v3/channels",
    accessToken,
    params,
  );

  const channel = data.items[0];
  if (!channel) {
    throw new Error("No YouTube channel was returned for this Google account.");
  }

  return channel;
}

async function fetchRecentVideos(accessToken: string, uploadsPlaylistId: string): Promise<Video[]> {
  const playlist = await googleGet<{ items: { contentDetails: { videoId: string } }[] }>(
    "https://youtube.googleapis.com/youtube/v3/playlistItems",
    accessToken,
    {
      maxResults: process.env.YOUTUBE_REPORT_VIDEO_LIMIT ?? "25",
      part: "contentDetails",
      playlistId: uploadsPlaylistId,
    },
  );
  const ids = playlist.items.map((item) => item.contentDetails.videoId);

  if (ids.length === 0) {
    return [];
  }

  const videos = await googleGet<{ items: Video[] }>("https://youtube.googleapis.com/youtube/v3/videos", accessToken, {
    id: ids.join(","),
    part: "snippet,statistics",
  });

  return videos.items;
}

async function fetchAnalytics(accessToken: string, startDate: string, endDate: string): Promise<AnalyticsRow[]> {
  const data = await googleGet<{
    rows?: Array<[string, number, number, number, number, number, number, number, number, number]>;
  }>("https://youtubeanalytics.googleapis.com/v2/reports", accessToken, {
    dimensions: "video",
    endDate,
    ids: "channel==MINE",
    maxResults: process.env.YOUTUBE_REPORT_VIDEO_LIMIT ?? "25",
    metrics:
      "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost,likes,comments,shares",
    sort: "-views",
    startDate,
  });

  return (data.rows ?? []).map((row) => ({
    videoId: row[0],
    views: row[1],
    watchMinutes: row[2],
    averageViewDuration: row[3],
    averageViewPercentage: row[4],
    subscribersGained: row[5],
    subscribersLost: row[6],
    likes: row[7],
    comments: row[8],
    shares: row[9],
  }));
}

async function fetchRecentComments(accessToken: string, videoIds: string[]) {
  const comments: Array<{ videoId: string; author: string; text: string; likeCount: number; publishedAt: string }> = [];

  for (const videoId of videoIds.slice(0, 5)) {
    try {
      const data = await googleGet<{
        items?: Array<{
          snippet: {
            topLevelComment: {
              snippet: {
                authorDisplayName: string;
                textDisplay: string;
                likeCount: number;
                publishedAt: string;
              };
            };
          };
        }>;
      }>("https://youtube.googleapis.com/youtube/v3/commentThreads", accessToken, {
        maxResults: "5",
        order: "time",
        part: "snippet",
        textFormat: "plainText",
        videoId,
      });

      for (const item of data.items ?? []) {
        const snippet = item.snippet.topLevelComment.snippet;
        comments.push({
          author: snippet.authorDisplayName,
          likeCount: snippet.likeCount,
          publishedAt: snippet.publishedAt,
          text: snippet.textDisplay,
          videoId,
        });
      }
    } catch (error) {
      comments.push({
        author: "YouTube API",
        likeCount: 0,
        publishedAt: new Date().toISOString(),
        text: `Could not fetch comments for ${videoId}: ${error instanceof Error ? error.message : String(error)}`,
        videoId,
      });
    }
  }

  return comments;
}

function buildVideoRows(videos: Video[], analyticsRows: AnalyticsRow[]) {
  const analyticsByVideo = new Map(analyticsRows.map((row) => [row.videoId, row]));

  return videos
    .map((video) => {
      const analytics = analyticsByVideo.get(video.id);
      const views = analytics?.views ?? toNumber(video.statistics.viewCount);
      const likes = analytics?.likes ?? toNumber(video.statistics.likeCount);
      const comments = analytics?.comments ?? toNumber(video.statistics.commentCount);
      const engagementRate = views > 0 ? ((likes + comments + (analytics?.shares ?? 0)) / views) * 100 : 0;

      return { analytics, comments, engagementRate, likes, video, views };
    })
    .sort((a, b) => b.views - a.views);
}

function buildRecommendations(rows: ReturnType<typeof buildVideoRows>): string[] {
  const top = rows[0];
  const weakest = [...rows].reverse().find((row) => row.views > 0) ?? rows[rows.length - 1];
  const highEngagement = rows.filter((row) => row.engagementRate >= 5);
  const lowEngagement = rows.filter((row) => row.views > 0 && row.engagementRate < 2);

  const tips = [
    "Post the next Short with the clearest hook in the first 1-2 seconds and keep the title built around the payoff, not the process.",
    "Reply to recent comments within the first hour after posting; use pinned comments to push viewers into a second video or playlist.",
    "Turn the best-performing topic into a repeatable series format with consistent title structure and visual packaging.",
  ];

  if (top) {
    tips.push(`Study "${top.video.snippet.title}" as the current benchmark: reuse its topic, pacing, title angle, or opening pattern.`);
  }

  if (weakest) {
    tips.push(`For "${weakest.video.snippet.title}", test a sharper title and a stronger opening frame before making more content in that lane.`);
  }

  if (highEngagement.length > 0) {
    tips.push("High-engagement videos deserve follow-ups quickly, even if raw views are not yet the highest.");
  }

  if (lowEngagement.length > 0) {
    tips.push("Low-engagement videos need a cleaner viewer promise: make the title, first frame, and first line all point at one emotional payoff.");
  }

  return tips;
}

function renderReport({
  analyticsRows,
  channel,
  comments,
  endDate,
  rows,
  startDate,
}: {
  analyticsRows: AnalyticsRow[];
  channel: Channel;
  comments: Awaited<ReturnType<typeof fetchRecentComments>>;
  endDate: string;
  rows: ReturnType<typeof buildVideoRows>;
  startDate: string;
}) {
  const recommendations = buildRecommendations(rows);
  const topRows = rows.slice(0, 10);
  const analyticsViews = analyticsRows.reduce((sum, row) => sum + row.views, 0);
  const analyticsWatchMinutes = analyticsRows.reduce((sum, row) => sum + row.watchMinutes, 0);
  const subscribersGained = analyticsRows.reduce((sum, row) => sum + row.subscribersGained, 0);
  const subscribersLost = analyticsRows.reduce((sum, row) => sum + row.subscribersLost, 0);

  return `# YouTube Report: ${channel.snippet.title}

Generated: ${new Date().toLocaleString()}
Window: ${startDate} to ${endDate}

## Executive Summary

- Subscribers: ${formatNumber(channel.statistics.subscriberCount)}${channel.statistics.hiddenSubscriberCount ? " (hidden by channel settings)" : ""}
- Lifetime channel views: ${formatNumber(channel.statistics.viewCount)}
- Uploaded videos: ${formatNumber(channel.statistics.videoCount)}
- Analytics-window views: ${formatNumber(analyticsViews)}
- Analytics-window watch time: ${formatNumber(Math.round(analyticsWatchMinutes))} minutes
- Net subscribers in window: ${formatNumber(subscribersGained - subscribersLost)} (${formatNumber(subscribersGained)} gained, ${formatNumber(subscribersLost)} lost)

## What Is Working

${topRows
  .slice(0, 5)
  .map((row, index) => {
    const retention = row.analytics ? `, avg view ${formatDuration(row.analytics.averageViewDuration)}, ${row.analytics.averageViewPercentage.toFixed(1)}% avg viewed` : "";
    return `${index + 1}. ${row.video.snippet.title}: ${formatNumber(row.views)} views, ${formatNumber(row.likes)} likes, ${formatNumber(row.comments)} comments, ${row.engagementRate.toFixed(2)}% engagement${retention}`;
  })
  .join("\n")}

## Needs Attention

${rows
  .filter((row) => row.views > 0)
  .slice(-5)
  .map((row, index) => `${index + 1}. ${row.video.snippet.title}: ${formatNumber(row.views)} views, ${row.engagementRate.toFixed(2)}% engagement`)
  .join("\n")}

## Top Video Detail

| Video | Published | Views | Likes | Comments | Shares | Avg View | Avg Viewed | Engagement |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${topRows
  .map((row) => {
    const analytics = row.analytics;
    return `| ${row.video.snippet.title.replace(/\|/g, "-")} | ${row.video.snippet.publishedAt.slice(0, 10)} | ${formatNumber(row.views)} | ${formatNumber(row.likes)} | ${formatNumber(row.comments)} | ${formatNumber(analytics?.shares)} | ${analytics ? formatDuration(analytics.averageViewDuration) : "n/a"} | ${analytics ? `${analytics.averageViewPercentage.toFixed(1)}%` : "n/a"} | ${row.engagementRate.toFixed(2)}% |`;
  })
  .join("\n")}

## Recent Comments

${comments
  .slice(0, 15)
  .map((comment) => `- ${comment.author} on ${comment.videoId}: ${comment.text.replace(/\s+/g, " ").slice(0, 220)}`)
  .join("\n")}

## Recommended Actions For Today

${recommendations.map((tip) => `- ${tip}`).join("\n")}

## Growth Experiments

- Test 3 title styles this week: curiosity gap, direct payoff, and search-friendly topic phrase.
- Make one follow-up Short for the best-performing video within 24-48 hours.
- Build each Short around a single repeatable viewer promise: surprise, transformation, proof, reaction, or payoff.
- Track videos with high engagement but modest views; those are candidates for better packaging rather than a bad idea.
`;
}

async function main() {
  const accessToken = await refreshAccessToken();
  const channel = await fetchChannel(accessToken);
  const now = new Date();
  const end = new Date(now);
  end.setUTCDate(end.getUTCDate() - 1);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - Number(process.env.YOUTUBE_REPORT_DAYS ?? 28) + 1);

  const startDate = yyyyMmDd(start);
  const endDate = yyyyMmDd(end);
  const [videos, analyticsRows] = await Promise.all([
    fetchRecentVideos(accessToken, channel.contentDetails.relatedPlaylists.uploads),
    fetchAnalytics(accessToken, startDate, endDate),
  ]);
  const rows = buildVideoRows(videos, analyticsRows);
  const comments = await fetchRecentComments(
    accessToken,
    rows.slice(0, 5).map((row) => row.video.id),
  );
  const report = renderReport({ analyticsRows, channel, comments, endDate, rows, startDate });
  const datedPath = path.join(reportDir, `${yyyyMmDd(now)}.md`);
  const latestPath = path.join(reportDir, "latest.md");

  await mkdir(reportDir, { recursive: true });
  await Promise.all([writeFile(datedPath, report), writeFile(latestPath, report)]);

  console.log(report);
  console.log(`\nSaved report to ${datedPath}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
