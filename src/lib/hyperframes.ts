import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { assertInside, exportsRoot } from "./paths";
import type { Highlight } from "./types";

export type HyperFramesCompositionInput = {
  videoId: string;
  highlight: Highlight;
  templateName: string;
  sourceVideoPath: string;
  outputDir: string;
};

export async function materializeHyperFramesComposition({
  videoId,
  highlight,
  templateName,
  sourceVideoPath,
  outputDir,
}: HyperFramesCompositionInput) {
  const workspace = path.join(outputDir, "hyperframes", highlight.type);
  assertInside(exportsRoot, workspace);
  await mkdir(workspace, { recursive: true });

  const design = [
    "# Shorts Factory Design",
    "",
    "## Style Prompt",
    "Mobile-first kinetic music-video overlays with bold readable type, hard cuts, beat pulses, and clean safe margins.",
    "",
    "## Colors",
    "- Background overlay: rgba(0, 0, 0, 0.45)",
    "- Text: #ffffff",
    "- Accent: #7dd3fc",
    "- Alert: #fb7185",
    "",
    "## Typography",
    "- Arial Black or system bold sans-serif",
    "",
    "## What NOT to Do",
    "- Do not use tiny text.",
    "- Do not cover faces in the center of the frame.",
    "- Do not rely on cloud assets.",
  ].join("\n");

  const index = [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '  <meta charset="utf-8" />',
    "  <title>Shorts Factory HyperFrames Draft</title>",
    "</head>",
    "<body>",
    `  <!-- Template: ${templateName}; videoId: ${videoId}; source: ${sourceVideoPath} -->`,
    '  <div data-composition-id="short" data-width="1080" data-height="1920" data-duration="20">',
    "    <div class=\"frame\">HyperFrames adapter ready. FFmpeg is the default MVP renderer.</div>",
    "  </div>",
    "  <style>",
    "    body { margin: 0; background: #050505; color: white; font-family: Arial, sans-serif; }",
    "    .frame { width: 1080px; height: 1920px; display: flex; align-items: center; justify-content: center; padding: 96px; font-size: 72px; text-align: center; box-sizing: border-box; }",
    "  </style>",
    "</body>",
    "</html>",
  ].join("\n");

  await writeFile(path.join(workspace, "DESIGN.md"), design);
  await writeFile(path.join(workspace, "index.html"), index);
  return workspace;
}
