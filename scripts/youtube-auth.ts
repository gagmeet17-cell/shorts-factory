import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { exec } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
];

const tokenPath = path.join(process.cwd(), "config", "youtube-token.json");

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}. Add it to .env.local before running this script.`);
  }

  return value;
}

function openBrowser(url: string) {
  const escapedUrl = url.replace(/"/g, '\\"');
  const command =
    process.platform === "win32"
      ? `start "" "${escapedUrl}"`
      : process.platform === "darwin"
        ? `open "${escapedUrl}"`
        : `xdg-open "${escapedUrl}"`;

  exec(command);
}

async function waitForOAuthCode(port: number, expectedState: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      try {
        const requestUrl = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
        const code = requestUrl.searchParams.get("code");
        const state = requestUrl.searchParams.get("state");
        const error = requestUrl.searchParams.get("error");

        if (error) {
          response.writeHead(400, { "content-type": "text/plain" });
          response.end(`Authorization failed: ${error}`);
          server.close();
          reject(new Error(`Google authorization failed: ${error}`));
          return;
        }

        if (!code || state !== expectedState) {
          response.writeHead(400, { "content-type": "text/plain" });
          response.end("Missing authorization code or state mismatch.");
          return;
        }

        response.writeHead(200, { "content-type": "text/plain" });
        response.end("YouTube authorization complete. You can close this tab and return to Codex.");
        server.close();
        resolve(code);
      } catch (error) {
        server.close();
        reject(error);
      }
    });

    server.on("error", reject);
    server.listen(port, "127.0.0.1");
  });
}

async function exchangeCodeForToken({
  clientId,
  clientSecret,
  code,
  redirectUri,
}: {
  clientId: string;
  clientSecret: string;
  code: string;
  redirectUri: string;
}) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    }),
  });

  if (!response.ok) {
    throw new Error(`Token exchange failed: ${response.status} ${await response.text()}`);
  }

  return response.json();
}

async function main() {
  const clientId = requiredEnv("YOUTUBE_CLIENT_ID");
  const clientSecret = requiredEnv("YOUTUBE_CLIENT_SECRET");
  const port = Number(process.env.YOUTUBE_OAUTH_PORT ?? 53682);
  const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
  const state = randomBytes(24).toString("hex");

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.search = new URLSearchParams({
    access_type: "offline",
    client_id: clientId,
    include_granted_scopes: "true",
    prompt: "consent",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES.join(" "),
    state,
  }).toString();

  const codePromise = waitForOAuthCode(port, state);
  console.log(`Opening Google authorization in your browser...`);
  console.log(`If it does not open, visit this URL:\n${authUrl.toString()}\n`);
  openBrowser(authUrl.toString());

  const code = await codePromise;
  const token = await exchangeCodeForToken({ clientId, clientSecret, code, redirectUri });

  if (!token.refresh_token) {
    throw new Error("Google did not return a refresh token. Re-run with prompt consent enabled.");
  }

  await mkdir(path.dirname(tokenPath), { recursive: true });
  await writeFile(
    tokenPath,
    JSON.stringify(
      {
        created_at: new Date().toISOString(),
        scopes: SCOPES,
        token,
      },
      null,
      2,
    ),
  );

  console.log(`Saved YouTube OAuth token to ${tokenPath}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
