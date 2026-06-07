import { UploadBox } from "@/components/UploadBox";
import Link from "next/link";

export default function Home() {
  return (
    <main className="shell">
      <section className="hero">
        <p className="eyebrow">Local video clips, no cloud</p>
        <h1>Shorts Factory</h1>
        <p className="lede">
          Upload one video, detect the strongest moments, and render vertical
          Shorts you can preview and download.
        </p>
        <Link className="button secondary inline" href="/dynamic-lyrics">
          Open Dynamic Lyrics
        </Link>
      </section>
      <UploadBox />
    </main>
  );
}
