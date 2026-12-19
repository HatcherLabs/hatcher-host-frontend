"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { BellPlus, X } from "lucide-react";
import { chatRequest, type ChatTurn } from "@/lib/direct-chat";
import s from "./ChatWatch.module.css";

type Watch = {
  id: string;
  turnId: string;
  url: string;
  kind: "text" | "link";
  phrase: string;
  state:
    | "waiting"
    | "retry"
    | "candidate"
    | "already"
    | "notified"
    | "expired"
    | "stopped";
  expires: string;
};
const active = (w: Watch) =>
  ["waiting", "retry", "candidate"].includes(w.state);
export function useChatWatches(conversation: string | null, owner?: string) {
  const key = owner + "|" + conversation;
  const [snapshot, set] = useState<{ key: string; items: Watch[] }>({
    key: "",
    items: [],
  });
  const [revision, refresh] = useState(0);
  useEffect(() => {
    if (!conversation || !owner) return;
    let disposed = false;
    async function load() {
      try {
        const items = await chatRequest<Watch[]>(
          "/conversations/" + encodeURIComponent(conversation!) + "/watches",
        );
        if (!disposed) set({ key, items });
      } catch {
        /* Preserve the last known state on transient failures. */
      }
    }
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 60000);
    return () => {
      disposed = true;
      clearInterval(timer);
    };
  }, [key, conversation, owner, revision]);
  return {
    items: snapshot.key === key ? snapshot.items : [],
    update(w: Watch) {
      set((prev) => ({
        key,
        items: [
          w,
          ...(prev.key === key ? prev.items : []).filter(
            (v) => v.turnId !== w.turnId,
          ),
        ],
      }));
      refresh((v) => v + 1);
    },
  };
}
function dateAfter(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function ChatWatch({
  turn,
  watch,
  update,
  locale,
}: {
  turn: ChatTurn;
  watch?: Watch;
  update: (w: Watch) => void;
  locale: string;
}) {
  const t = useTranslations("chatWatch");
  const sources = Array.from(
    new Set(
      (turn.response.match(/https:\/\/[^\s<>"'\])]+/gi) || []).map((u) =>
        u.replace(/[.,;:!?]+$/, ""),
      ),
    ),
  ).slice(0, 12);
  const modal = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState(watch?.url || sources[0] || "");
  const [kind, setKind] = useState(watch?.kind || "text");
  const [phrase, setPhrase] = useState(watch?.phrase || "");
  const [date, setDate] = useState(() => dateAfter(30));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const title = t("title");
  async function submit(stop = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (stop && watch) {
        await chatRequest("/watches/" + watch.id + "/stop", {
          method: "POST",
          body: "{}",
        });
        update({ ...watch, state: "stopped" });
      } else {
        const row = await chatRequest<Watch>("/watches", {
          method: "POST",
          body: JSON.stringify({
            turnId: turn.id,
            url: url.trim(),
            kind,
            phrase: phrase.trim(),
            locale,
            expires: new Date(date + "T23:59:59").toISOString(),
          }),
        });
        update(row);
        modal.current?.close();
      }
    } catch {
      setError(stop ? t("stopError") : t("startError"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.wrap}>
      {watch && (
        <div role="status">
          <strong>{t(watch.state)}</strong>
          <br />
          <a href={watch.url} target="_blank" rel="noopener noreferrer">
            {new URL(watch.url).hostname}
          </a>{" "}
          · {t(watch.kind)} “{watch.phrase}”{" "}
          {active(watch) &&
            " · " +
              t("until") +
              " " +
              new Date(watch.expires).toLocaleDateString(locale)}
        </div>
      )}
      {watch && active(watch) ? (
        <>
          <button disabled={busy} onClick={() => submit(true)}>
            {t("stop")}
          </button>
          {error && <span role="alert">{error}</span>}
        </>
      ) : (
        <button
          onClick={() => {
            setError("");
            modal.current?.showModal();
          }}
        >
          <BellPlus size={16} />
          {title}
        </button>
      )}
      <dialog
        ref={modal}
        aria-label={title}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <header>
            <strong>{title}</strong>
            <button
              type="button"
              disabled={busy}
              aria-label={t("close")}
              onClick={() => modal.current?.close()}
            >
              <X size={18} />
            </button>
          </header>
          <p>{t("intro")}</p>
          {sources.length > 1 && (
            <label>
              {t("sources")}
              <select
                value={sources.includes(url) ? url : ""}
                onChange={(e) => setUrl(e.target.value)}
              >
                <option value="">{t("other")}</option>
                {sources.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            {t("page")}
            <input
              type="url"
              required
              pattern="https://.+"
              maxLength={2048}
              placeholder="https://…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
          <label>
            {t("when")}
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as Watch["kind"])}
            >
              <option value="text">{t("exact")}</option>
              <option value="link">{t("contains")}</option>
            </select>
          </label>
          <label>
            {t("words")}
            <input
              required
              minLength={3}
              maxLength={120}
              value={phrase}
              placeholder={t("example")}
              onChange={(e) => setPhrase(e.target.value)}
            />
          </label>
          <label>
            {t("end")}
            <input
              required
              type="date"
              min={dateAfter(1)}
              max={dateAfter(90)}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <p>{t("detail")}</p>
          {error && <span role="alert">{error}</span>}
          <button
            className={s.start}
            disabled={busy || phrase.trim().length < 3}
          >
            {busy ? t("checking") : t("confirm")}
          </button>
        </form>
      </dialog>
    </div>
  );
}
