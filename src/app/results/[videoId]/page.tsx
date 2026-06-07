import Link from "next/link";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

import { ResultsClient } from "@/components/ResultsClient";
import { captionsExist, readProjectEdits } from "@/lib/captions";
import {
  assertInside,
  exportDir,
  exportsRoot,
  readAnalysis,
  readUploadMetadata,
} from "@/lib/paths";
import type { GeneratedShort } from "@/lib/types";

export const dynamic = "force-dynamic";

const estimatedMbps = 25;

function estimateDownloadSeconds(fileSizeBytes: number) {
  const bits = fileSizeBytes * 8;
  const seconds = bits / (estimatedMbps * 1_000_000);
  return Math.max(1, Math.ceil(seconds));
}

async function addDownloadMetadata(shorts: GeneratedShort[]) {
  return Promise.all(
    shorts.map(async (item) => {
      try {
        const safePath = assertInside(exportsRoot, item.path);
        const fileStats = await stat(safePath);
        return {
          ...item,
          fileSizeBytes: fileStats.size,
          estimatedDownloadSeconds: estimateDownloadSeconds(fileStats.size),
        };
      } catch {
        return item;
      }
    }),
  );
}

export default async function ResultsPage({
  params,
}: {
  params: Promise<{ videoId: string }>;
}) {
  const { videoId } = await params;
  const [analysis, existingShorts, edits, hasCaptions, uploadMetadata] = await Promise.all([
    readAnalysis(videoId).catch(() => null),
    readFile(path.join(exportDir(videoId), "shorts.json"), "utf8")
      .then((raw) => addDownloadMetadata((JSON.parse(raw).shorts ?? []) as GeneratedShort[]))
      .catch(() => []),
    readProjectEdits(videoId),
    captionsExist(videoId),
    readUploadMetadata(videoId).catch(() => null),
  ]);

  if (analysis) {
    return (
      <ResultsClient
        analysis={analysis}
        initialShorts={existingShorts}
        initialBurnCaptions={edits.burnCaptions}
        initialHasCaptions={hasCaptions}
        initialTextOverlays={edits.customTextOverlays}
        initialSoundtrackName={uploadMetadata?.soundtrack?.originalName ?? null}
      />
    );
  }

  return (
    <main className="shell narrow">
      <section className="panel">
        <p className="eyebrow">Analysis not found</p>
        <h1>Nothing to show yet</h1>
        <p className="muted">
          Upload a video and run analysis before opening the results page.
        </p>
        <Link className="button primary inline" href="/">
          Back to upload
        </Link>
      </section>
    </main>
  );
}
