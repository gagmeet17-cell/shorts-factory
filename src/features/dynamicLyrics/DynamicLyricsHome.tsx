"use client";

import Link from "next/link";
import { useState } from "react";

import { EnhancedVideoLyricsPanel } from "./EnhancedVideoLyricsPanel";
import { ShortsLyricsPanel } from "./ShortsLyricsPanel";

type Mode = "enhanced" | "shorts";

export function DynamicLyricsHome() {
  const [mode, setMode] = useState<Mode>("enhanced");

  return (
    <main className="shell dynamicLyricsShell">
      <section className="hero compact">
        <p className="eyebrow">Lyric Intelligence Engine</p>
        <h1>Dynamic Lyrics</h1>
        <p className="lede">
          Align pasted lyrics to vocals locally, detect rhythm and flow, then export enhanced videos or vertical Shorts with lyric timing assets.
        </p>
        <Link className="button secondary inline" href="/">
          Back to classic Shorts
        </Link>
      </section>

      <section className="modeCards">
        <button className={`modeCard ${mode === "enhanced" ? "selected" : ""}`} type="button" onClick={() => setMode("enhanced")}>
          <strong>Enhanced Video with Dynamic Lyrics</strong>
          <span>Full video, aspect choices, enhancements, timing files, reports.</span>
        </button>
        <button className={`modeCard ${mode === "shorts" ? "selected" : ""}`} type="button" onClick={() => setMode("shorts")}>
          <strong>Shorts Conversion with Dynamic Lyrics</strong>
          <span>Auto-pick hooks, choruses, drops, rap verses, and emotional lines.</span>
        </button>
      </section>

      {mode === "enhanced" ? <EnhancedVideoLyricsPanel /> : <ShortsLyricsPanel />}
    </main>
  );
}
