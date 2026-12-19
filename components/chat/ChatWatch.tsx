"use client";
import { useEffect, useRef, useState } from "react";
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
    if (
      !conversation ||
      !owner ||
      process.env.NEXT_PUBLIC_CHAT_WATCH_ENABLED !== "true"
    )
      return;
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
  const ro = locale === "ro";
  const t = (a: string, b: string) => (ro ? a : b);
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
  const title = t("Anunță-mă când se schimbă", "Notify me when this changes");
  const status = ro
    ? {
        waiting: "Urmărire activă",
        candidate: "Așteptăm a doua confirmare",
        retry: "Pagina nu a putut fi verificată. Reîncercăm.",
        already:
          "Condiția era deja îndeplinită la prima verificare. Urmărirea s-a încheiat.",
        expired: "Urmărire expirată",
        notified: "Schimbare confirmată. Ai primit o notificare.",
        stopped: "Urmărire oprită",
      }
    : {
        waiting: "Watching",
        candidate: "Waiting for a second confirmation",
        retry: "Page unavailable. Retrying.",
        already: "Already matched on the first check. Monitoring ended.",
        expired: "Expired",
        notified: "Change confirmed. Notification sent.",
        stopped: "Stopped",
      };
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
            locale: ro ? "ro" : "en",
            expires: new Date(date + "T23:59:59").toISOString(),
          }),
        });
        update(row);
        modal.current?.close();
      }
    } catch {
      setError(
        stop
          ? t("Nu am putut opri. Reîncearcă.", "Could not stop. Try again.")
          : t(
              "Nu am putut activa urmărirea. Verifică pagina publică, expresia și data. Poți avea maximum 10 urmăriri active.",
              "Could not start. Check the public page, phrase and date. Up to 10 active watches.",
            ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.wrap}>
      {watch && (
        <div role="status">
          <strong>{status[watch.state]}</strong>
          <br />
          <a href={watch.url} target="_blank" rel="noopener noreferrer">
            {new URL(watch.url).hostname}
          </a>{" "}
          · {watch.kind === "link" ? "Link" : "Text"} “{watch.phrase}”{" "}
          {active(watch) &&
            " · " +
              t("până la ", "until ") +
              new Date(watch.expires).toLocaleDateString(locale)}
        </div>
      )}
      {watch && active(watch) ? (
        <>
          <button disabled={busy} onClick={() => submit(true)}>
            {t("Oprește", "Stop watching")}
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
              aria-label={t("Închide", "Close")}
              onClick={() => modal.current?.close()}
            >
              <X size={18} />
            </button>
          </header>
          <p>
            {t(
              "Verificăm doar textul din pagini publice HTTPS, fără autentificare sau JavaScript. Nu interpretăm sensul paginii.",
              "We only check text on public HTTPS pages without sign-in or JavaScript. We don’t interpret meaning.",
            )}
          </p>
          {sources.length > 1 && (
            <label>
              {t("Surse din răspuns", "Answer sources")}
              <select
                value={sources.includes(url) ? url : ""}
                onChange={(e) => setUrl(e.target.value)}
              >
                <option value="">{t("Altă pagină", "Other page")}</option>
                {sources.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            {t("Pagina publică", "Public page")}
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
            {t("Anunță-mă când apare", "Notify me when this appears")}
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as Watch["kind"])}
            >
              <option value="text">{t("Textul exact", "Exact text")}</option>
              <option value="link">
                {t("Un link cu textul", "A link containing")}
              </option>
            </select>
          </label>
          <label>
            {t("Cuvintele căutate", "Words to match")}
            <input
              required
              minLength={3}
              maxLength={120}
              value={phrase}
              placeholder={t("lista beneficiarilor", "list of beneficiaries")}
              onChange={(e) => setPhrase(e.target.value)}
            />
          </label>
          <label>
            {t("Oprește la sfârșitul zilei", "Stop at the end of")}
            <input
              required
              type="date"
              min={dateAfter(1)}
              max={dateAfter(90)}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <p>
            {t(
              "Verificăm la 30 de minute, fără diferențe între litere mari și mici. Primești o singură notificare în aplicație după două confirmări consecutive.",
              "We check every 30 minutes, ignoring case. You get one in-app alert after two consecutive matches.",
            )}
          </p>
          {error && <span role="alert">{error}</span>}
          <button
            className={s.start}
            disabled={busy || phrase.trim().length < 3}
          >
            {busy
              ? t("Verificăm…", "Checking…")
              : t("Confirmă urmărirea", "Confirm watch")}
          </button>
        </form>
      </dialog>
    </div>
  );
}
