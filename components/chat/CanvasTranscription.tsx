"use client";
import { prepareRecording } from "@/lib/canvas-upload";
import { useState, useRef } from "react";
import { chatRequest } from "@/lib/direct-chat";
import { studioKind, type StudioAsset } from "@/lib/studio";
import styles from "./StudioWorkspace.module.css";

type Result = {
  requestId: string;
  text: string;
  timed: boolean;
  status: string;
  credits: number;
};
export default function CanvasTranscription({
  assets,
  balance,
  onComplete,
  onBusy,
}: {
  assets: StudioAsset[];
  balance: number;
  onComplete: () => Promise<void>;
  onBusy: (busy: boolean) => void;
}) {
  const [assetId, select] = useState("");
  const [file, setFile] = useState<File>();
  const [model, choose] = useState("venice/elevenlabs/scribe-v2");
  const [script, write] = useState("");
  const [quote, setQuote] = useState<{ required: number; seconds: number }>();
  const [result, setResult] = useState<Result>();
  const [error, warn] = useState("");
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  function reset() {
    setQuote(undefined);
    setResult(undefined);
    warn("");
  }
  async function perform(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    onBusy(true);
    warn("");
    try {
      await task();
    } catch (e) {
      warn(e instanceof Error ? e.message : "Could not process recording.");
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  async function submit() {
    const input = file
      ? {
          model,
          audio: await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () =>
              reject(new Error("Cannot read this recording."));
            reader.onload = () => resolve(String(reader.result).split(",")[1]);
            reader.readAsDataURL(file);
          }),
        }
      : { model, assetId };
    const path = "/studio/transcribe";
    if (!quote) {
      setQuote(
        await chatRequest<{ required: number; seconds: number }>(
          path + "/quote",
          { method: "POST", body: JSON.stringify(input) },
        ),
      );
      return;
    }
    const requestId = crypto.randomUUID();
    setQuote(undefined);
    const next = await chatRequest<Result>(path, {
      method: "POST",
      body: JSON.stringify({
        ...input,
        script: script.trim() || undefined,
        maxCredits: quote.required,
        requestId,
      }),
    });
    setFile(undefined);
    setResult(next);
    await onComplete();
  }
  async function download(format: string) {
    if (!result) return;
    let offset: number | null = 0;
    const parts: string[] = [];
    do {
      const page: { content: string; nextOffset: number | null } =
        await chatRequest(
          "/studio/transcribe/" +
            result.requestId +
            "?format=" +
            format +
            "&offset=" +
            offset,
        );
      parts.push(page.content);
      offset = page.nextOffset;
    } while (offset !== null);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(parts, { type: "text/plain;charset=utf-8" }),
    );
    link.download = "canvas-transcript." + format;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  return (
    <div className={styles.createGrid}>
      <section className={styles.composer} aria-label="Transcribe audio">
        <h2>Transcribe audio</h2>
        <p className={styles.hint}>
          Choose a recording up to 10 minutes. Only its audio is sent to the speech provider
          for transcription.
        </p>
        <label>
          From your library
          <select
            disabled={busy}
            value={assetId}
            onChange={(e) => {
              reset();
              select(e.target.value);
              setFile(undefined);
              if (picker.current) picker.current.value = "";
            }}
          >
            <option value="">Select audio or video</option>
            {assets
              .filter(
                (a) =>
                  a.status === "completed" &&
                  ["audio", "video"].includes(studioKind(a.model) ?? ""),
              )
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.prompt.slice(0, 70)}
                </option>
              ))}
          </select>
        </label>
        <label>
          Upload audio up to 100 MiB or video up to 250 MiB · 10 minutes max
          <input
            type="file"
            ref={picker}
            disabled={busy}
            accept="audio/*,video/*"
            onChange={(e) => {
              reset();
              const f = e.target.files?.[0];
              select("");
              setFile(undefined);
              e.target.value = "";
              if (f)
                void perform(async () => setFile(await prepareRecording(f)));
            }}
          />
        </label>
        {file && (
          <p role="status">
            {file.name} · {Math.ceil(file.size / 1024)} KiB
          </p>
        )}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <label>
          Transcription model
          <select
            value={model}
            disabled={busy}
            onChange={(e) => {
              reset();
              choose(e.target.value);
            }}
          >
            <option value="venice/elevenlabs/scribe-v2">
              Scribe v2 · recommended for timing
            </option>
            <option value="venice/openai/whisper-large-v3">
              Whisper Large v3 · estimated captions
            </option>
          </select>
        </label>
        <label>
          Smart alignment · optional
          <textarea
            value={script}
            maxLength={12000}
            disabled={busy}
            onChange={(e) => {
              write(e.target.value);
              setResult(undefined);
            }}
            placeholder="Paste the spoken script to match it to word timestamps."
          />
        </label>
        <p className={styles.hint}>
          Timing is approximate. If the words differ too much or word timing is
          unavailable, you’ll get the original transcript.
        </p>
        {!busy && !file && !assetId && (
          <p className={styles.hint}>Select a recording to check the price.</p>
        )}
        {quote && (
          <p role="status">
            {quote.seconds} seconds · {quote.required} AI Credits{" "}
            {quote.required > balance ? "· Insufficient balance" : ""}
          </p>
        )}
        <button
          type="button"
          className={styles.primary}
          disabled={
            busy || (!file && !assetId) || (!!quote && quote.required > balance)
          }
          onClick={() => void perform(submit)}
        >
          {busy
            ? "Processing…"
            : quote
              ? "Transcribe for " + quote.required + " credits"
              : "Check price"}
        </button>
      </section>
      <section className={styles.composer} aria-label="Transcript">
        <h2>Transcript</h2>
        {!result ? (
          <p className={styles.hint}>
            Review the price before transcribing. Download the result here
            within one hour.
          </p>
        ) : (
          <>
            <p className={styles.hint}>
              {result.credits} AI Credits · Download within one hour
            </p>
            {result.status === "unmatched" && (
              <p role="status">
                Couldn’t match the script. Showing the original transcript.
              </p>
            )}
            {result.status.startsWith("estimated") && (
              <p role="status">
                Caption times are estimated from speech and pauses. Review them before export.
                {result.status === "estimated_unmatched" && " The script did not match, so the original transcript is shown."}
              </p>
            )}
            {result.status === "approximate" && (
              <p>Script matched · approximate timing</p>
            )}
            {!result.timed && (
              <p>Word and segment timestamps were unavailable.</p>
            )}
            <textarea
              readOnly
              aria-label="Transcript preview"
              value={result.text}
            />
            <div className={styles.tabs}>
              {(result.timed
                ? ["txt", "srt", "vtt", "json"]
                : ["txt", "json"]
              ).map((f) => (
                <button
                  type="button"
                  disabled={busy}
                  key={f}
                  onClick={() => void perform(() => download(f))}
                >
                  ↓ {f.toUpperCase()}
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
