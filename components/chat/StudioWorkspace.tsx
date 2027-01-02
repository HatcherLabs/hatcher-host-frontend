"use client";

import { prepareLipAudio, prepareClip, preparePhoto, imageTypes } from "@/lib/canvas-upload";
import { useCallback, useMemo, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Download,
  Film,
  ImageIcon,
  Loader2,
  Menu,
  Music2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { Link } from "@/i18n/routing";
import {
  chatRequest,
  DEFAULT_CHAT_MODEL,
  type ChatAccount,
  type ChatCreateKind,
  type ChatCreateTool,
  type ChatModel,
  type Conversation,
} from "@/lib/direct-chat";
import {
  generationModels,
  savedGenerationModel,
  type GenerationModel,
  studioKind,
  studioMediaUrls,
  type StudioAsset,
} from "@/lib/studio";
import { dialogueCast, type AudioMode } from "@/lib/canvas-speech";
import CanvasTranscription from "./CanvasTranscription";
import CanvasMedia from "./CanvasMedia";
import styles from "./StudioWorkspace.module.css";

const MODES = [
  {
    id: "image",
    label: "Image",
    Icon: ImageIcon,
    prompt:
      "An editorial product photograph of a silver headphone on warm sandstone, soft morning light, clean composition.",
  },
  {
    id: "video",
    label: "Video",
    Icon: Film,
    prompt:
      "A slow cinematic camera push through a sunlit greenhouse. Leaves move gently in the breeze, warm natural colors.",
  },
  {
    id: "audio",
    label: "Audio",
    Icon: Music2,
    prompt:
      "An instrumental electronic track for a product launch. Warm synths, a confident beat, and a spacious, uplifting atmosphere.",
  },
] as const;
type Library = { assets: StudioAsset[]; nextCursor: string | null };

export default function StudioWorkspace({
  guest,
  onMenu,
  onPlans,
  onBusyChange,
  onAccountChange,
}: {
  guest: boolean;
  onMenu: () => void;
  onPlans: () => void;
  onBusyChange: (busy: boolean) => void;
  onAccountChange: () => void | Promise<void>;
}) {
  const routeParams = useSearchParams();
  const [kind, setKind] = useState<ChatCreateKind>("image");
  const [tab, setTab] = useState<"create" | "library" | "transcribe">("create");
  useEffect(() => {
    const nextKind = routeParams.get("kind");
    if (nextKind === "speech" || nextKind === "dialogue") {
      setKind("audio");
      setAudioMode(nextKind);
    }
    if (nextKind === "image" || nextKind === "video" || nextKind === "audio")
      setKind(nextKind);
    setTab(routeParams.get("view") === "library" ? "library" : "create");
  }, [routeParams]);

  const [mountedTranscript, mountTranscript] = useState(false);
  const [editImage, setEditImage] = useState("");
  const [photoId, setPhotoId] = useState("");
  const [frameId, setFrameId] = useState("");
  const sourceAssetId = kind === "image" ? photoId : frameId;
  const setSourceAssetId = kind === "image" ? setPhotoId : setFrameId;
  const [characterImage, setCharacterImage] = useState("");
  const [angles, setAngles] = useState<string[]>([]);
  const [extras, setExtras] = useState<string[][]>([]);
  const [scenes, setScenes] = useState<string[]>([]);
  const [uploadError, setUploadError] = useState<{
    field: string;
    mode: string;
    message: string;
  }>();
  function feedback(field: string, images: string[]) {
    return (
      <>
        {uploadError?.field === field && uploadError.mode === tool?.id && (
          <span role="alert" className={styles.error}>
            {uploadError.message}
          </span>
        )}
        {images.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- Local photo preview
          <img
            key={i}
            alt={field + " preview " + (i + 1)}
            src={src}
            style={{ width: 96, height: 96, objectFit: "contain" }}
          />
        ))}
      </>
    );
  }
  async function readGroup(
    field: string,
    input: HTMLInputElement,
    max: number,
    save: (urls: string[]) => void,
  ) {
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length) return;
    setUploadError(undefined);
    setReadingImage(true);
    try {
      if (files.length > max)
        throw new Error("Choose up to " + max + " images.");
      const data: string[] = [];
      // Process one at a time to bound memory on phones.
      for (const file of files)
        data.push(
          await preparePhoto(
            file,
            max > 1
              ? 128 * 1024
              : tool?.characterReference || tool?.requiresVideo
                ? 960 * 1024
                : undefined,
          ),
        );
      save(data);
    } catch (e) {
      setUploadError({
        field,
        mode: tool?.id ?? "",
        message: e instanceof Error ? e.message : "Could not read the photo.",
      });
    } finally {
      setReadingImage(false);
    }
  }
  const [clip, setClip] = useState("");
  const [clipError, setClipError] = useState("");
  const [readingClip, setReadingClip] = useState(false);
  const [clipPercent, setClipPercent] = useState(0);
  async function loadClip(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setClip("");
    setClipError("");
    setReadingClip(true);
    setClipPercent(0);
    setQuote(null);
    try {
      setClip(await prepareClip(file, setClipPercent));
    } catch (error) {
      setClipError(error instanceof Error ? error.message : "Could not convert video. Try a shorter MP4.");
    } finally { setReadingClip(false); }
  }
  const [styleImage, setStyleImage] = useState("");
  const [startingImage, setStartingImage] = useState("");

  const [ratio, setRatio] = useState("");
  const [portraitOnly, setPortraitOnly] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const libraryPosition = useRef(0);
  useEffect(() => {
    const area = viewport.current;
    if (area) area.scrollTop = tab === "library" ? libraryPosition.current : 0;
  }, [tab]);
  const [readingImage, setReadingImage] = useState(false);
  const [audioMode, setAudioMode] = useState<AudioMode>("music");
  const spoken = kind === "audio" && audioMode !== "music";
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftKey = kind === "audio" ? audioMode : kind;
  const prompt = drafts[draftKey] ?? "";
  const setPrompt = (text: string) =>
    setDrafts((prev) => ({ ...prev, [draftKey]: text }));
  const [voice, setVoice] = useState("");
  const [cast, setCast] = useState(new Map<string, string>());
  const [voiceModel, setVoiceModel] = useState("");
  const [speechTools, setSpeechTools] = useState<GenerationModel[]>([]);
  const [tools, setTools] = useState<GenerationModel[]>([]);
  const [selectedModels, setSelectedModels] = useState<
    Partial<Record<ChatCreateKind, string>>
  >({});
  const [balance, setBalance] = useState(0);
  const [model, setModel] = useState("");
  const [assets, setAssets] = useState<StudioAsset[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(!guest);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  const locked = useRef(false);
  const allModels = spoken
    ? speechTools
    : tools.filter((item) => item.kind === kind);
  const portraitModels = allModels.filter((m) => m.configured && m.aspectRatios?.includes("9:16"));
  const filtering = portraitOnly && kind !== "audio" && portraitModels.length > 0;
  const availableModels = filtering ? portraitModels : allModels;
  const tool =
    availableModels.find(
      (item) => item.id === (spoken ? voiceModel : selectedModels[kind]),
    ) ??
    availableModels.find((item) => item.default && item.configured) ??
    availableModels.find((item) => item.configured) ??
    availableModels[0];
  const editor = tools.find(
    (t) => t.kind === "image" && t.requiresImage && t.configured,
  );
  const sourceVideo = tool?.requiresVideo ? clip : undefined;
  const lipModel = allModels.find(m => m.id === "venice/lip-sync" && m.configured);
  const dubModel = allModels.find(m => m.id === "venice/video-dub" && m.configured);
  const dub = !!dubModel && tool?.id === dubModel.id;
  const lip = dub || (!!lipModel && tool?.id === lipModel.id);
  const [lipMode,setLipMode] = useState("voice");
  const [lipVoice,setLipVoice] = useState("");
  const [lipTrack,setLipTrack] = useState("");
  const [lipFile,setLipFile] = useState("");
  const [lipReading,setLipReading] = useState(false);
  const lipVoices = speechTools.find(m=>m.id==="venice/elevenlabs-tts-v4-turbo")?.voices ?? [];
  const lipTracks = assets.filter(a=>studioKind(a.model)==="audio" && a.status==="completed");
  const lipInput = lipMode==="voice" ? (lipVoices.includes(lipVoice)?lipVoice:lipVoices[0]) : lipMode==="library" ? lipTracks.find(a=>a.id===lipTrack)?.id : lipFile;
  const lipArgs = !lip ? {} : lipMode==="voice" ? {lipVoice:lipInput} : lipMode==="library" ? {audioAssetId:lipInput} : {sourceAudio:lipInput};
  const motion = allModels.find(m => m.configured && m.requiresVideo && m.requiresImage && m.id.includes("standard")) ??
    allModels.find(m => m.configured && m.requiresVideo && m.requiresImage);
  const editVideo = allModels.find(m => m !== dubModel && m.configured && m.requiresVideo && !m.requiresImage);
  const editing = kind === "image" && !!tool?.requiresImage;
  const sourceImage = editing
    ? editImage
    : kind === "image"
      ? styleImage
      : startingImage;
  const setSourceImage = editing
    ? setEditImage
    : kind === "image"
      ? setStyleImage
      : setStartingImage;
  function editPhoto(id = "") {
    if (!editor || readingImage) return;
    setUploadError(undefined);
    setPortraitOnly(false);
    setPhotoId(id);
    setEditImage("");
    setStyle("");
    setCount(1);
    setKind("image");
    setSelectedModels((prev) => ({ ...prev, image: editor.id }));
    setTab("create");
    setError("");
    setNotice("");
  }
  const imageVideo =
    availableModels.find(
      (item) =>
        item.configured &&
        !item.requiresVideo && item.requiresImage &&
        item.id === tool?.id + "-image-to-video",
    ) ??
    availableModels.find(
      (item) =>
        item.configured &&
        !item.requiresVideo && item.requiresImage &&
        item.id === tool?.id.replace("-text-to-video", "-image-to-video"),
    ) ??
    availableModels.find(
      (item) =>
        item.configured &&
        !item.requiresVideo && item.requiresImage &&
        item.provider === tool?.provider,
    ) ??
    availableModels.find((item) => item.configured && !item.requiresVideo && item.requiresImage);
  const aspectRatio = filtering ? "9:16" : tool?.aspectRatios?.includes(ratio) ? ratio : undefined;
  const referenceData = tool?.characterReference
    ? {
        ...(characterImage && (angles.length || extras.length)
          ? {
              elements: [[characterImage, ...angles], ...extras].map(
                ([front, ...views]) => ({
                  frontal_image_url: front,
                  ...(views.length ? { reference_image_urls: views } : {}),
                }),
              ),
            }
          : { characterImage: characterImage || undefined }),
        ...(scenes.length ? { sceneImageUrls: scenes } : {}),
      }
    : {};
  const missingImage = Boolean(
    tool?.requiresImage &&
    !sourceImage &&
    !sourceAssetId &&
    !(tool.characterReference && (characterImage || scenes.length)),
  );
  const clipTooLarge = !!sourceVideo && sourceVideo.length + (dub ? lipArgs.sourceAudio?.length ?? 0 : 0) + (tool?.requiresImage ? sourceImage.length : 0) > 6 * 1024 * 1024 - 50000;
  const tooLarge = clipTooLarge ||
    !!tool?.characterReference &&
    JSON.stringify([referenceData, sourceImage]).length >
      6 * 1024 * 1024 - 50000;
  const maxPromptChars =
    tool?.maxPromptChars ?? (kind === "audio" ? 2000 : 4000);
  const [count, setCount] = useState(1);
  const [style, setStyle] = useState("");
  type Options = {
    resolution?: string;
    seconds?: number;
    audio?: boolean;
    instrumental?: boolean;
  };
  const [choices, setChoices] = useState<Record<string, Options>>({});
  const selected = choices[tool?.id] ?? {};
  function choose(change: Options) {
    setChoices((previous) => ({
      ...previous,
      [tool.id]: { ...previous[tool.id], ...change },
    }));
  }
  const resolution = editing
    ? undefined
    : (selected.resolution ??
      tool?.parameters?.resolution ??
      tool?.resolutions?.[0]);
  const seconds =
    selected.seconds ??
    tool?.parameters?.duration_seconds ??
    (parseInt(tool?.parameters?.duration ?? "") || tool?.durations?.[0]);
  const audio = tool?.audioConfigurable ? (selected.audio ?? false) : undefined;
  const instrumental = tool?.instrumental
    ? (selected.instrumental ?? false)
    : undefined;
  const settings = useMemo(
    () => ({ resolution, seconds, audio, instrumental }),
    [resolution, seconds, audio, instrumental],
  );
  const custom = tool?.provider === "venice" || !!tool?.audioConfigurable;
  const voiceOptions = tool?.voices ?? [];
  const chosenVoice = voiceOptions.includes(voice)
    ? voice
    : (tool?.defaultVoice ?? "");
  const dialogue = dialogueCast(prompt, voiceOptions, cast);
  const scriptError = spoken && audioMode === "dialogue" ? dialogue.error : "";
  const speechArgs = spoken
    ? {
        kind: audioMode,
        ...(audioMode === "dialogue"
          ? { speakers: dialogue.speakers }
          : { voice: chosenVoice }),
      }
    : undefined;
  const example = lip ? "Hello from Hatcher Canvas. Look at me speak!" : tool?.requiresVideo
    ? tool.requiresImage
      ? "Make the character mirror the dancer’s movements and timing. Keep the face and costume consistent."
      : "Turn the scene into a playful clay animation. Preserve the camera movement and timing."
    : editing
    ? "Turn this photo into a cartoon. Keep the pose and the background."
    : spoken
      ? audioMode === "dialogue"
        ? "Mira: Did you hear that?\nLeo: It came from the attic.\nMira: Let's take a look."
        : "Welcome aboard. Our next stop is Porto, just in time for sunset."
      : MODES.find((item) => item.id === kind)!.prompt;
  const quoteBody =
    custom && (!lip || (lipInput && (lipMode!=="voice" || prompt.trim()))) &&
    (!tool?.requiresVideo || sourceVideo) &&
    !missingImage &&
    !tooLarge &&
    !guest &&
    tool?.configured &&
    (!spoken ||
      (prompt.trim() && !scriptError && prompt.trim().length <= maxPromptChars))
      ? JSON.stringify({
          model: tool.id,
          ...lipArgs, ...(lip && lipMode==="voice" ? {prompt:prompt.trim()} : {}),
          ...(speechArgs ? { ...speechArgs, prompt: prompt.trim() } : {}),
          settings,
          aspectRatio,
          ...referenceData,
          sourceVideo,
          sourceImage: tool.requiresImage
            ? sourceImage || undefined
            : undefined,
          sourceAssetId: tool.requiresImage
            ? sourceAssetId || undefined
            : undefined,
        })
      : "";
  const [quote, setQuote] = useState<{
    key: string;
    estimated: number;
    required: number;
  } | null>(null);
  const [quoteRetry, setQuoteRetry] = useState(0);
  const [quoteError, setQuoteError] = useState("");
  useEffect(() => {
    if (!quoteBody) return;
    let active = true;
    const timer = setTimeout(
      () => {
        setQuoteError("");
        chatRequest<{ estimated: number; required: number }>("/create/quote", {
          method: "POST",
          body: quoteBody,
        })
          .then((result) => {
            if (active) setQuote({ ...result, key: quoteBody });
          })
          .catch(() => {
            if (active) {
              setQuote(null);
              setQuoteError(dub ? "Check your video and speaker audio." : lip ? "Check your portrait and voice. Use 2–30 seconds of speech." : tool?.requiresVideo ? "Could not price this clip. Check its duration and format." : "Could not confirm the price for these settings.");
            }
          });
      },
      spoken ? 650 : 350,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [quoteBody, quoteRetry, spoken, lip, dub, tool?.requiresVideo]);
  const price = quote?.key === quoteBody ? quote : null;
  const hold = custom
    ? price?.required
    : (tool?.requiredAiCredits ?? tool?.estimatedAiCredits);
  const requiredCredits = (hold ?? Infinity) * count;
  const estimated = custom ? price?.estimated : tool?.estimatedAiCredits;
  const finalPrompt =
    (lip && lipMode!=="voice" ? "Lip sync to recording" : prompt.trim()) +
    (kind === "image" && style ? "\nVisual style: " + style : "");
  function generationHint() {
    if (busy) return "Generating…";
    if (loading) return "Loading Canvas…";
    if (checking) return "Checking media status…";
    if (readingImage) return "Preparing your photo…";
    if (readingClip) return "Preparing video…";
    if (!tool?.configured) return "Choose an available generation model.";
    if (!model) return "Refresh Canvas to load the chat model.";
    if (tool.requiresVideo && !sourceVideo) return clipError || "Select a video to continue.";
    if (clipTooLarge) return "Choose a smaller clip or character photo.";
    if (missingImage) return "Select a valid image to continue.";
    if (tooLarge) return "Remove one or more references.";
    if (lip && (lipReading || !lipInput)) return lipReading ? "Preparing audio…" : "Choose a voice or recording.";
    if (!finalPrompt) return "Describe what you want to create or change.";
    if (finalPrompt.length > maxPromptChars) return "Shorten your prompt.";
    if (finalPrompt.length < (tool.minPromptChars ?? 1))
      return "Add more detail to your prompt.";
    if (custom && !price) return quoteError || "Checking the price…";
    if (balance < requiredCredits)
      return "Not enough AI Credits for these settings.";
    return "";
  }
  const disabledReason = generationHint();
  const referenceModel = availableModels.find(
    (item) => item.configured && item.supportsReference,
  );
  const mode = MODES.find((item) => item.id === kind)!;

  const reloadLibrary = useCallback(async () => {
    const result = await chatRequest<Library>("/studio/library");
    setAssets(result.assets);
    setCursor(result.nextCursor);
  }, []);
  const reloadBalance = useCallback(async () => {
    const account = await chatRequest<ChatAccount>("/account");
    setBalance(account.walletBalance);
    await onAccountChange();
  }, [onAccountChange]);
  useEffect(() => {
    if (guest) return;
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      chatRequest<{
        tools: ChatCreateTool[];
        models?: GenerationModel[];
        speechModels?: GenerationModel[];
      }>("/create/config?videoInputs=1&speech=1&clips=1&lip=2"),
      chatRequest<ChatAccount>("/account"),
      chatRequest<{ models: ChatModel[] }>("/models"),
      chatRequest<Library>("/studio/library"),
    ])
      .then(([config, account, models, library]) => {
        if (!active) return;
        setTools(generationModels(config));
        setSpeechTools(config.speechModels ?? []);
        setBalance(account.walletBalance);
        setModel(
          models.models.find((item) => item.id === DEFAULT_CHAT_MODEL)?.id ??
            models.models[0]?.id ??
            "",
        );
        setAssets(library.assets);
        setCursor(library.nextCursor);
      })
      .catch((e) => {
        if (active) setError(e.message || "Canvas could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [guest, retry]);

  async function generate() {
    if (locked.current || disabledReason || guest || !tool) return;
    locked.current = true;
    setBusy(true);
    onBusyChange(true);
    setError("");
    setNotice("");
    try {
      const conversation = await chatRequest<Conversation>("/conversations", {
        method: "POST",
        body: JSON.stringify({ model }),
      });
      for (let index = 0; index < count; index++) {
        const result = await chatRequest<{ turn: StudioAsset; done: boolean }>(
          "/create",
          {
            method: "POST",
            body: JSON.stringify({
              requestId: crypto.randomUUID(),
              conversationId: conversation.id,
              kind,
              ...speechArgs, ...lipArgs,
              // Historical image capability IDs are omitted for older API compatibility.
              ...(tool.id === "seedream_image" ? {} : { model: tool.id }),
              aspectRatio,
              ...(custom ? { settings, maxCredits: hold } : {}),
              sourceImage:
                (tool.requiresImage || tool.supportsReference) && sourceImage
                  ? sourceImage
                  : undefined,
              sourceAssetId:
                tool.requiresImage && sourceAssetId ? sourceAssetId : undefined,
              ...referenceData,
              sourceVideo,
              prompt: finalPrompt,
            }),
          },
        );
        setAssets((previous) => [
          {
            ...result.turn,
            speech: speechArgs,
          },
          ...previous.filter((asset) => asset.id !== result.turn.id),
        ]);
        if (
          result.turn.status === "failed" ||
          result.turn.status === "submission_unconfirmed"
        )
          throw new Error(result.turn.response || "Generation failed.");
        setNotice(
          count > 1
            ? "Submitted " + (index + 1) + " of " + count + " creations."
            : result.done
              ? "Saved to your library."
              : "Generation started. You can leave Canvas and check its status later.",
        );
      }
      // Release one-off clip uploads only after the entire batch is accepted.
      // Keep reusable character sheets and library selections in the editor.
      if (sourceVideo) {
        setClip("");
        if (tool.requiresImage && sourceImage) setSourceImage("");
        setQuote(null);
      }
      await reloadBalance();
    } catch (e) {
      setError(
        `${(e as Error).message} Check your library before starting another generation.`,
      );
      // A stale price needs a fresh quote and a new user decision, never an automatic retry.
      if (custom) {
        setQuote(null);
        setQuoteRetry((previous) => previous + 1);
      }
      await Promise.allSettled([reloadLibrary(), reloadBalance()]);
    } finally {
      locked.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }
  async function checkStatus(asset: StudioAsset) {
    const assetKind = studioKind(asset.model);
    if (!assetKind || locked.current) return;
    locked.current = true;
    setChecking(asset.id);
    onBusyChange(true);
    setError("");
    try {
      const result = await chatRequest<{ turn: StudioAsset; done: boolean }>(
        "/create/status",
        {
          method: "POST",
          body: JSON.stringify({ turnId: asset.id, kind: assetKind }),
        },
      );
      setAssets((previous) =>
        previous.map((item) =>
          item.id === asset.id ? { ...item, ...result.turn } : item,
        ),
      );
      setNotice(
        result.done
          ? "Your creation is ready."
          : result.turn.status === "failed"
            ? result.turn.response
            : "Still generating. Check again in a little while.",
      );
      await reloadBalance();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      locked.current = false;
      setChecking(null);
      onBusyChange(false);
    }
  }
  async function loadMore() {
    if (!cursor || loading) return;
    setLoading(true);
    try {
      const result = await chatRequest<Library>(
        `/studio/library?cursor=${encodeURIComponent(cursor)}`,
      );
      setAssets((previous) => [
        ...previous,
        ...result.assets.filter(
          (item) => !previous.some((asset) => asset.id === item.id),
        ),
      ]);
      setCursor(result.nextCursor);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  const shown =
    tab === "library"
      ? assets
      : assets.filter((asset) => studioKind(asset.model) === kind);
  return (
    <section className={styles.studio} aria-label="Hatcher Canvas">
      <header className={styles.header}>
        <button
          className={styles.mobile}
          onClick={onMenu}
          aria-label="Open navigation"
        >
          <Menu size={20} />
        </button>
        <div className={styles.identity}>
          <Sparkles size={18} />
          <strong>Canvas</strong>
          <span>Create something worth sharing.</span>
        </div>
        <button className={styles.balance} onClick={onPlans}>
          {guest ? "Plans & credits" : `${balance.toLocaleString()} AI Credits`}
        </button>
      </header>
      <div className={styles.body} ref={viewport} tabIndex={0} role="region" aria-label="Canvas workspace"
        onScroll={(e) => { if (tab === "library") libraryPosition.current = e.currentTarget.scrollTop; }}>
        <div className={styles.title}>
          <span>HATCHER CANVAS</span>
          <h1>Your ideas, in every format.</h1>
          <p>Make an image. Set a scene in motion. Find its sound.</p>
        </div>
        <div className={styles.tabs} aria-label="Canvas views">
          <button
            disabled={busy}
            aria-pressed={tab === "create"}
            onClick={() => setTab("create")}
          >
            Create
          </button>
          {!guest && (
            <button
              disabled={busy}
              aria-pressed={tab === "transcribe"}
              onClick={() => {
                mountTranscript(true);
                setTab("transcribe");
              }}
            >
              Transcribe
            </button>
          )}
          <button
            disabled={busy}
            aria-pressed={tab === "library"}
            onClick={() => setTab("library")}
          >
            Your library
          </button>
        </div>
        {error && (
          <div role="alert" className={styles.error}>
            {error}{" "}
            <button
              disabled={busy || Boolean(checking)}
              onClick={() => setRetry((value) => value + 1)}
            >
              Refresh Canvas
            </button>
          </div>
        )}
        {notice && (
          <p role="status" className={styles.notice}>
            {notice}
          </p>
        )}
        {!guest && mountedTranscript && (
          <div hidden={tab !== "transcribe"}>
            <CanvasTranscription
              assets={assets}
              balance={balance}
              onComplete={reloadBalance}
              onBusy={(v) => {
                setBusy(v);
                onBusyChange(v);
              }}
            />
          </div>
        )}
        {tab === "create" && (
          <div className={styles.createGrid}>
            <section className={styles.composer} aria-label="Create media">
              <div className={styles.modeTabs}>
                {MODES.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    disabled={busy}
                    aria-pressed={kind === id}
                    onClick={() => {
                      setPortraitOnly(false);
                      setKind(id);
                      setNotice("");
                    }}
                  >
                    <Icon size={17} />
                    {label}
                  </button>
                ))}
              </div>
              {kind === "audio" && (
                <div
                  className={styles.modeTabs}
                  role="group"
                  aria-label="Audio type"
                >
                  {(["music", "speech", "dialogue"] as const).map((item) => (
                    <button
                      type="button"
                      key={item}
                      disabled={busy}
                      aria-pressed={audioMode === item}
                      onClick={() => {
                        setAudioMode(item);
                        setNotice("");
                        setError("");
                      }}
                    >
                      {item[0].toUpperCase() + item.slice(1)}
                    </button>
                  ))}
                </div>
              )}
              {kind === "image" && editor && (
                <div className={styles.modeTabs}>
                  <button
                    type="button"
                    disabled={busy || readingImage}
                    aria-pressed={!editing}
                    onClick={() =>
                      setSelectedModels((prev) => ({ ...prev, image: "" }))
                    }
                  >
                    New image
                  </button>
                  <button
                    type="button"
                    disabled={busy || readingImage}
                    aria-pressed={editing}
                    onClick={() => {
                      if (!editing) editPhoto();
                    }}
                  >
                    Edit image
                  </button>
                </div>
              )}
              {editing && (
                <>
                  <p className={styles.hint}>
                    Upload a JPEG, PNG or HEIC up to 50 MiB below, or edit a
                    photo from your library. Your original stays unchanged.
                  </p>
                  {sourceImage && (
                    // eslint-disable-next-line @next/next/no-img-element -- Local photo preview
                    <img
                      alt="Photo to edit"
                      src={sourceImage}
                      style={{
                        width: "100%",
                        maxHeight: 180,
                        objectFit: "contain",
                      }}
                    />
                  )}
                  {photoId && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPhotoId("")}
                    >
                      Remove library photo
                    </button>
                  )}
                </>
              )}
              {lip && <div className={styles.settings}>
                <label>Audio source<select disabled={busy || lipReading} value={lipMode} onChange={e=>setLipMode(e.target.value)}>
                  <option value="voice">Generate with voice</option>
                  <option value="library">Use Canvas audio</option>
                  <option value="upload">Upload recording</option>
                </select></label>
                {lipMode==="voice" ? <label>Voice<select disabled={busy} value={lipInput??""} onChange={e=>setLipVoice(e.target.value)}>
                  {lipVoices.map(v=><option key={v}>{v}</option>)}
                </select></label> : lipMode==="library" ? <label>Saved audio<select disabled={busy} value={lipInput??""} onChange={e=>setLipTrack(e.target.value)}>
                  <option value="">Select recording</option>
                  {lipTracks.map(a=><option key={a.id} value={a.id}>{a.prompt.slice(0,55)} · {new Date(a.createdAt).toLocaleString()}</option>)}
                </select></label> : <label>MP3 or WAV<input type="file" accept="audio/mpeg,audio/wav,.mp3,.wav" disabled={busy||lipReading} onChange={async e=>{
                  const f=e.target.files?.[0]; if(!f)return;
                  setLipReading(true);setLipFile("");setError("");
                  try{setLipFile(await prepareLipAudio(f))}catch(err){setError((err as Error).message)}finally{setLipReading(false)}
                }}/></label>}
                {lipMode==="upload" && lipFile && <audio controls src={lipFile}/>}
                <p>{dub ? "Use a clip with one visible speaker. The video is trimmed or the last frame held to fit the voice." : "Use a clear front-facing portrait."} {lipMode==="voice" ? "Keep the script under 15 seconds. The quote covers voice and up to 15 seconds of video. Generated speech is saved and billed even if video fails." : "Choose 2–30 seconds of speech."}</p>
              </div>}
              {(!lip || lipMode==="voice") && <><label className={styles.label} htmlFor="studio-prompt">
                {lip ? "Text to speak" : editing
                  ? "Describe your changes"
                  : spoken
                    ? audioMode === "speech"
                      ? "Text to read aloud"
                      : "Dialogue script"
                    : "Describe your " + (kind === "audio" ? "music" : kind)}
              </label>
              <textarea
                id="studio-prompt"
                maxLength={maxPromptChars}
                value={prompt}
                disabled={busy}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder={lip ? "Enter the exact words to speak" : example}
              />
              <div className={styles.promptMeta}>
                <button disabled={busy} onClick={() => setPrompt(example)}>
                  Try an example
                </button>
                <span>
                  {finalPrompt.length.toLocaleString()} /{" "}
                  {maxPromptChars.toLocaleString()}
                </span>
              </div>
              </>}
              {kind === "video" && (motion || editVideo || lipModel || dubModel) && (
                <div className={styles.clipModes}>
                  {[lipModel,dubModel,motion, editVideo].map(m => m && (
                    <button key={m.id} type="button" className={styles.portrait}
                      aria-pressed={m===dubModel ? dub : m===lipModel ? lip && !dub : !dub && !!tool?.requiresVideo && !!tool.requiresImage === !!m.requiresImage}
                      disabled={busy || readingImage || readingClip || !!checking}
                      onClick={() => {
                        setPortraitOnly(false);
                        setRatio("");
                        setSelectedModels(prev => ({ ...prev, video: m.id }));
                      }}>
                      {m===dubModel ? "Video Dub" : m===lipModel ? "Lip Sync" : m.requiresImage ? "Motion transfer" : "Edit video"}
                    </button>
                  ))}
                </div>
              )}
              <div className={styles.settings}>
                {kind !== "audio" && portraitModels.length > 0 && !editing && (
                  <button type="button" className={styles.portrait} aria-pressed={filtering}
                    disabled={busy || readingImage || !!checking}
                    onClick={() => {
                      if (!filtering && tool && !portraitModels.includes(tool)) {
                        const compatible = portraitModels.find(m => !!m.requiresImage === !!tool.requiresImage);
                        if (!compatible) return;
                        setSelectedModels(previous => ({ ...previous, [kind]: compatible.id }));
                      }
                      setPortraitOnly(!filtering);
                      setRatio(filtering ? "" : "9:16");
                    }}>
                    9:16 · Portrait {filtering ? "✓ · Show all formats" : "· " + portraitModels.length + " models"}
                  </button>
                )}
                <label htmlFor="generation-model">Generation model</label>
                {guest ? (
                  <span>Sign in to choose a model</span>
                ) : (
                  <select
                    id="generation-model"
                    value={tool?.id ?? ""}
                    disabled={
                      loading ||
                      busy ||
                      Boolean(checking) ||
                      !availableModels.length
                    }
                    onChange={(event) =>
                      spoken
                        ? setVoiceModel(event.target.value)
                        : setSelectedModels((previous) => ({
                            ...previous,
                            [kind]: event.target.value,
                          }))
                    }
                  >
                    {!availableModels.length && (
                      <option value="">No models available</option>
                    )}
                    {availableModels.map((item) => (
                      <option
                        key={item.id}
                        value={item.id}
                        disabled={!item.configured}
                      >
                        {item.label}
                        {" · Hatcher AI "}
                        {spoken
                          ? "· MP3"
                          : item.requiresVideo ? "· priced by clip" : "· ~" + item.estimatedAiCredits + " credits"}
                        {!item.configured ? " (unavailable)" : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {tool?.requiresVideo && (
                <div className={styles.clipInput}>
                  <label>
                    MP4, MOV or WebM · up to 250 MiB · compressed locally if needed
                    <input type="file" accept="video/mp4,video/quicktime,video/webm" disabled={busy || readingClip}
                      onChange={event => void loadClip(event.currentTarget)} />
                  </label>
                  <p className={styles.hint}>{tool.requiresImage
                    ? "Use a short clip with one clearly visible subject, then add a character photo in a similar pose."
                    : "Describe the changes to your original footage."} The clip is sent for pricing before generation.</p>
                  {readingClip && <span role="status">Preparing video… {clipPercent}%</span>}
                  {clipError && <span role="alert">{clipError}</span>}
                  {sourceVideo && <>
                    <video controls playsInline preload="metadata" src={sourceVideo} aria-label="Source clip preview" />
                    <button type="button" disabled={busy} onClick={() => setClip("")}>Remove clip</button>
                  </>}
                </div>
              )}
              {kind === "video" && !tool?.requiresVideo &&
                tool?.requiresImage &&
                !tool.aspectRatios?.length && (
                  <p className={styles.hint}>
                    Video format follows the starting image.
                  </p>
                )}
              {tool?.aspectRatios?.length === 1 && <p className={styles.hint}>Fixed format · {tool.aspectRatios[0]}</p>}
              {Boolean(tool?.aspectRatios && tool.aspectRatios.length > 1) && (
                <label>
                  {kind === "video" ? "Video format" : "Aspect ratio"}
                  <select
                    disabled={busy}
                    value={aspectRatio ?? ""}
                    onChange={(e) => { setPortraitOnly(false); setRatio(e.target.value); }}
                  >
                    <option value="">Model default</option>
                    {tool?.aspectRatios?.map((value) => (
                      <option key={value} value={value}>
                        {value === "9:16"
                          ? "9:16 · Portrait"
                          : value === "16:9"
                            ? "16:9 · Landscape"
                            : value}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {tool && (
                <fieldset
                  className={[styles.settings, styles.options].join(" ")}
                  disabled={busy || readingImage}
                >
                  <legend>Generation settings</legend>
                  {spoken && audioMode === "speech" && (
                    <label>
                      Voice
                      <select
                        value={chosenVoice}
                        onChange={(event) => setVoice(event.target.value)}
                      >
                        {voiceOptions.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {spoken &&
                    audioMode === "dialogue" &&
                    dialogue.speakers.map(({ name, voice }) => (
                      <label className={styles.speaker} key={name}>
                        {name}
                        <select
                          aria-label={"Voice for " + name}
                          value={voice}
                          onChange={(event) =>
                            setCast(new Map(cast).set(name, event.target.value))
                          }
                        >
                          {voiceOptions.map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                    ))}
                  <label>
                    Outputs
                    <select
                      value={count}
                      onChange={(e) => setCount(Number(e.target.value))}
                    >
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  {kind === "image" && (
                    <label>
                      Style
                      <select
                        value={style}
                        onChange={(e) => setStyle(e.target.value)}
                      >
                        <option value="">From prompt</option>
                        {[
                          "Photographic",
                          "Cinematic",
                          "Illustration",
                          "Anime",
                          "Watercolor",
                          "Oil painting",
                          "3D render",
                          "Pixel art",
                          "Minimalist",
                        ].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {!!tool.resolutions?.length && (
                    <label>
                      Resolution
                      <select
                        value={resolution}
                        onChange={(e) => choose({ resolution: e.target.value })}
                      >
                        {tool.resolutions.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {!!tool.durations?.length && (
                    <label>
                      Duration
                      <select
                        value={seconds}
                        onChange={(e) =>
                          choose({ seconds: Number(e.target.value) })
                        }
                      >
                        {tool.durations.map((v) => (
                          <option key={v} value={v}>
                            {v} seconds
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {tool.audioConfigurable && (
                    <label>
                      Video sound
                      <select
                        value={String(audio)}
                        onChange={(e) =>
                          choose({ audio: e.target.value === "true" })
                        }
                      >
                        <option value="false">Off</option>
                        <option value="true">On</option>
                      </select>
                    </label>
                  )}
                  {tool.instrumental && (
                    <label>
                      Music
                      <select
                        value={String(instrumental)}
                        onChange={(e) =>
                          choose({ instrumental: e.target.value === "true" })
                        }
                      >
                        <option value="false">From prompt</option>
                        <option value="true">Instrumental</option>
                      </select>
                    </label>
                  )}
                </fieldset>
              )}
              {kind === "image" &&
                !editing &&
                !tool?.supportsReference &&
                referenceModel && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setSelectedModels((prev) => ({
                        ...prev,
                        image: referenceModel.id,
                      }))
                    }
                  >
                    Use a style reference with {referenceModel.label}
                  </button>
                )}
              {(tool?.supportsReference ||
                tool?.requiresImage ||
                (kind === "video" && !tool?.requiresVideo && imageVideo)) &&
                (tool?.characterReference
                  ? ["start", "character"]
                  : ["start"]
                ).map((role) => (
                  <label key={role}>
                    {editing
                      ? photoId
                        ? "Replace library photo"
                        : "Upload photo to edit"
                      : tool?.supportsReference
                        ? "Style reference · optional PNG or JPEG"
                        : role === "start"
                          ? sourceAssetId
                            ? "Starting image selected from library"
                            : tool?.requiresImage
                              ? tool.characterReference
                                ? "Starting image (optional)"
                                : tool.requiresVideo ? "Character photo" : "Starting image"
                              : `Upload a starting image with ${imageVideo?.label}`
                          : "Character sheet (optional)"}
                    <input
                      type="file"
                      accept={imageTypes}
                      disabled={busy || readingImage}
                      onChange={(e) => {
                        if (!e.currentTarget.files?.length) return;
                        if (role === "start") {
                          setSourceAssetId("");
                          setSourceImage("");
                        } else {
                          setCharacterImage("");
                          setAngles([]);
                          setExtras([]);
                        }
                        void readGroup(role, e.currentTarget, 1, (images) => {
                          if (role === "start") {
                            if (!tool?.requiresImage && imageVideo)
                              setSelectedModels((prev) => ({
                                ...prev,
                                video: imageVideo.id,
                              }));
                            setSourceImage(images[0]);
                          } else setCharacterImage(images[0]);
                        });
                      }}
                    />
                    <span className={styles.hint}>
                      JPEG, PNG or HEIC · 50 MiB per file
                    </span>
                    {feedback(
                      role,
                      role === "start"
                        ? sourceImage && !editing
                          ? [sourceImage]
                          : []
                        : characterImage
                          ? [characterImage]
                          : [],
                    )}
                    {role === "start" && sourceImage && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setSourceImage("")}
                      >
                        Remove selected image
                      </button>
                    )}
                    {role === "character" && characterImage && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setCharacterImage("");
                          setAngles([]);
                          setExtras([]);
                        }}
                      >
                        Remove character sheet
                      </button>
                    )}
                  </label>
                ))}
              {tool?.characterReference && (
                <>
                  <p className={styles.hint}>
                    Choose a starting frame, a character or a scene. Refer to
                    characters as @Element1 and scenes as @Image1 in your
                    prompt.
                  </p>
                  {sourceAssetId && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setSourceAssetId("")}
                    >
                      Remove library frame
                    </button>
                  )}
                  {characterImage && (
                    <>
                      <label>
                        Extra views of @Element1 (up to 3)
                        <input
                          type="file"
                          accept={imageTypes}
                          multiple
                          disabled={busy || readingImage}
                          onChange={(e) =>
                            void readGroup(
                              "angles",
                              e.currentTarget,
                              3,
                              setAngles,
                            )
                          }
                        />
                        {feedback("angles", angles)}
                      </label>
                      {angles.length > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setAngles([])}
                        >
                          Remove extra views ({angles.length})
                        </button>
                      )}
                      {extras.map((group, index) => (
                        <button
                          type="button"
                          key={index}
                          disabled={busy}
                          onClick={() =>
                            setExtras((items) =>
                              items.filter((_, i) => i !== index),
                            )
                          }
                        >
                          {feedback("element", group)} Remove @Element
                          {index + 2} ({group.length} images)
                        </button>
                      ))}
                      {extras.length < 3 && (
                        <label>
                          Add @Element{extras.length + 2} (front first, then up
                          to 3 views)
                          <input
                            type="file"
                            accept={imageTypes}
                            multiple
                            disabled={busy || readingImage}
                            onChange={(e) =>
                              void readGroup(
                                "extras",
                                e.currentTarget,
                                4,
                                (urls) =>
                                  setExtras((items) => [...items, urls]),
                              )
                            }
                          />
                          {feedback("extras", [])}
                        </label>
                      )}
                    </>
                  )}
                  <label>
                    Scene references (up to 4)
                    <input
                      type="file"
                      accept={imageTypes}
                      multiple
                      disabled={busy || readingImage}
                      onChange={(e) =>
                        void readGroup("scenes", e.currentTarget, 4, setScenes)
                      }
                    />
                    {feedback("scenes", scenes)}
                  </label>
                  {scenes.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setScenes([])}
                    >
                      Remove scenes ({scenes.length})
                    </button>
                  )}
                  {tooLarge && (
                    <p role="alert">
                      Use smaller references or remove images to fit the 6 MiB
                      request limit.
                    </p>
                  )}
                </>
              )}
              {spoken && (
                <p className={styles.hint}>
                  {audioMode === "dialogue"
                    ? "Write 2–8 lines, one reply per line. Start with a name and a colon. Each reply is generated separately and joined into one MP3."
                    : "Enter the exact words to speak in your chosen language. The output is an MP3."}
                </p>
              )}
              {scriptError && prompt.trim() && (
                <p role="alert">{scriptError}</p>
              )}
              {kind === "audio" && !spoken && (
                <p className={styles.hint}>
                  {tool?.id === "venice/elevenlabs-sound-effects-v2"
                    ? "Describe the sound, setting and timing of your effect."
                    : "Choose a model and describe the musical style and mood. You can include original lyrics where supported."}
                </p>
              )}
              {finalPrompt.length > maxPromptChars && (
                <p role="alert">
                  Shorten the prompt or choose a model with a larger limit.
                </p>
              )}
              {tool?.description && (
                <p className={styles.hint}>{tool.description}</p>
              )}
              {!guest &&
                !loading &&
                availableModels.filter((item) => item.configured).length ===
                  1 && (
                  <p className={styles.hint}>
                    One model is available for this format right now.
                  </p>
                )}
              {quoteBody && quoteError && (
                <button
                  type="button"
                  onClick={() => setQuoteRetry((v) => v + 1)}
                >
                  {quoteError} Retry
                </button>
              )}
              {tool?.minPromptChars && tool.minPromptChars > 1 && (
                <p className={styles.hint}>
                  Minimum {tool.minPromptChars} characters
                </p>
              )}
              <div className={styles.cost}>
                <span>
                  Estimated total · {count} {count === 1 ? "output" : "outputs"}
                </span>
                <strong>
                  {estimated != null
                    ? `~${(estimated * count).toLocaleString()} AI Credits`
                    : "—"}
                </strong>
              </div>
              {tool && (
                <p className={styles.hint}>
                  Final usage may vary.
                  {estimated != null && requiredCredits > estimated * count
                    ? ` At least ${requiredCredits} credits are needed for the temporary hold; unused credits are released.`
                    : ""}
                </p>
              )}
              {kind !== "image" && tool && (
                <p className={styles.hint}>
                  {tool.statusCheckAiCredits === 0
                    ? "Status checks are free. Your completed creation is saved even if you close this page."
                    : `Status checks cost approximately ${tool.statusCheckAiCredits ?? 1} additional AI Credit(s) each.`}
                </p>
              )}
              {guest ? (
                <Link
                  className={styles.primary}
                  href="/login?return=%2F%3Fmode%3Dcanvas"
                >
                  Sign in to create <ArrowUpRight size={16} />
                </Link>
              ) : (
                <>
                  {disabledReason && (
                    <p className={styles.hint} role="status" id="canvas-reason">
                      {disabledReason}
                    </p>
                  )}
                  <button
                    className={styles.primary}
                    onClick={() => void generate()}
                    disabled={Boolean(disabledReason)}
                    aria-describedby={
                      disabledReason ? "canvas-reason" : undefined
                    }
                  >
                    {busy ? (
                      <>
                        <Loader2 className={styles.spin} size={17} />
                        Generating…
                      </>
                    ) : (
                      <>
                        <Sparkles size={17} />
                        {editing
                          ? "Apply changes"
                          : "Generate " + (kind === "audio" ? audioMode : kind)}
                      </>
                    )}
                  </button>
                </>
              )}
              {!guest && !loading && tool && !tool.configured && (
                <p className={styles.hint}>
                  This generation service is temporarily unavailable.
                </p>
              )}
              {!guest && tool && hold != null && balance < requiredCredits && (
                <button className={styles.creditLink} onClick={onPlans}>
                  Add AI Credits to generate
                </button>
              )}
              <p className={styles.hint}>
                Canvas uses the same account AI Credits as Chat and your agents.
                No separate Canvas subscription.
              </p>
            </section>
            <div className={styles.direction}>
              <div className={styles.art} aria-hidden="true">
                <div />
                <div />
                <div />
                <span>
                  <mode.Icon size={34} />
                </span>
              </div>
              <span className={styles.eyebrow}>FROM IDEA TO OUTPUT</span>
              <h2>
                {kind === "image"
                  ? "Make the first impression."
                  : kind === "video"
                    ? "Give the moment motion."
                    : spoken
                      ? audioMode === "speech"
                        ? "Read it aloud."
                        : "Give each speaker a voice."
                      : "Set the whole mood."}
              </h2>
              <p>
                {kind === "image"
                  ? "Describe the subject, lighting and composition. Your finished image appears below, ready to download or reuse as inspiration."
                  : kind === "video"
                    ? "Describe a scene, a clear action and a camera movement. Your generation stays in your library while it renders."
                    : spoken
                      ? "Choose your voices and review the total cost before generating. Your audio will appear in the library."
                      : "Describe a genre, mood and instruments. Build a soundtrack for your next idea."}
              </p>
              <div className={styles.steps}>
                <span>
                  01 <b>Describe</b>
                </span>
                <span>
                  02 <b>Generate</b>
                </span>
                <span>
                  03 <b>Keep & share</b>
                </span>
              </div>
            </div>
          </div>
        )}
        <section className={styles.library} aria-label="Saved creations">
          <div className={styles.libraryHeading}>
            <div>
              <h2>{tab === "library" ? "Your library" : "Recent creations"}</h2>
              <p>Saved across Chat and Canvas.</p>
            </div>
            {!guest && (
              <button
                disabled={loading || busy || Boolean(checking)}
                onClick={() =>
                  void reloadLibrary().catch((e) => setError(e.message))
                }
              >
                <RefreshCw size={15} />
                Refresh library
              </button>
            )}
          </div>
          {loading && <p role="status">Loading Canvas…</p>}
          {!shown.length && !loading && (
            <div className={styles.empty}>
              <ImageIcon size={25} />
              <strong>
                {guest
                  ? "A home for everything you create."
                  : "Your next creation starts here."}
              </strong>
              <p>
                {guest
                  ? "Sign in to generate images, video and music, and keep them together."
                  : "Choose a format and describe your idea. Saved results will appear here."}
              </p>
            </div>
          )}
          <div className={styles.assets}>
            {shown.map((asset) => {
              const assetKind = studioKind(asset.model);
              const urls = studioMediaUrls(asset.response);
              const statusTool =
                [...tools, ...speechTools].find(
                  (item) => item.id === savedGenerationModel(asset.model),
                ) ?? tools.find((item) => asset.model === `media/${item.id}`);
              return (
                <article key={asset.id} className={styles.asset}>
                  {urls.length ? (
                    urls.map((url, index) =>
                      url.startsWith("/chat/create/content/") ? (
                        <div key={url} className={styles.preview}>
                          <CanvasMedia
                            path={url}
                            kind={assetKind ?? "image"}
                            title={asset.prompt}
                          />
                        </div>
                      ) : (
                        <div key={url} className={styles.preview}>
                          {/* Native images support generated data URLs and arbitrary provider hosts. */}
                          {assetKind === "image" ? (
                            // eslint-disable-next-line @next/next/no-img-element -- Generated media supports data URLs.
                            <img src={url} alt={asset.prompt} loading="lazy" />
                          ) : assetKind === "video" ? (
                            <video
                              controls
                              preload="metadata"
                              src={url}
                              aria-label={asset.prompt}
                            />
                          ) : (
                            <audio
                              controls
                              preload="none"
                              src={url}
                              aria-label={asset.prompt}
                            />
                          )}
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            download={
                              url.startsWith("data:")
                                ? `hatcher-${asset.id}.png`
                                : undefined
                            }
                            aria-label={`Open or download ${assetKind} ${index + 1}`}
                          >
                            <Download size={16} />
                          </a>
                        </div>
                      ),
                    )
                  ) : (
                    <div className={styles.pending}>
                      <Film size={25} />
                      <strong>
                        {asset.status === "generating"
                          ? "Generation in progress"
                          : asset.status === "submitting"
                            ? "Submission awaiting confirmation"
                            : "No output available"}
                      </strong>
                      <p>
                        {asset.status === "generating"
                          ? "Your job is saved. Check when you are ready."
                          : asset.status === "failed"
                            ? asset.response
                            : "Refresh the library before trying again."}
                      </p>
                    </div>
                  )}
                  <div className={styles.assetDetails}>
                    <span>
                      {statusTool?.label ?? savedGenerationModel(asset.model)} ·{" "}
                      {asset.creditsCharged == null
                        ? "Usage pending confirmation"
                        : `${asset.creditsCharged} credits used`}
                    </span>
                    <p>{asset.prompt}</p>
                    {["completed", "failed"].includes(asset.status) && (
                      <button
                        disabled={busy || !!checking}
                        onClick={async () => {
                          if (
                            !window.confirm(
                              "Remove this creation from your library? Usage records will be kept.",
                            )
                          )
                            return;
                          try {
                            await chatRequest(
                              "/studio/library/" + encodeURIComponent(asset.id),
                              { method: "DELETE" },
                            );
                            setAssets((prev) =>
                              prev.filter((item) => item.id !== asset.id),
                            );
                            if (photoId === asset.id) setPhotoId("");
                            if (frameId === asset.id) setFrameId("");
                            await reloadLibrary();
                          } catch (e) {
                            setError((e as Error).message);
                          }
                        }}
                      >
                        Remove from library
                      </button>
                    )}
                    {asset.status === "generating" && asset.generationId && (
                      <button
                        disabled={busy || Boolean(checking)}
                        onClick={() => void checkStatus(asset)}
                      >
                        {checking === asset.id
                          ? "Checking…"
                          : statusTool?.statusCheckAiCredits === 0
                            ? "Check status (free)"
                            : `Check status (~${statusTool?.statusCheckAiCredits ?? 1} credits)`}
                      </button>
                    )}
                    {assetKind === "image" &&
                      asset.status === "completed" &&
                      editor && (
                        <button
                          disabled={busy}
                          onClick={() => editPhoto(asset.id)}
                        >
                          Edit image
                        </button>
                      )}
                    {assetKind === "image" &&
                      asset.status === "completed" &&
                      tools.some(
                        (t) =>
                          t.kind === "video" && !t.requiresVideo && t.requiresImage && t.configured,
                      ) && (
                        <button
                          disabled={busy}
                          onClick={() => {
                            const video =
                              tools.find(t => t.kind === "video" && !t.requiresVideo && t.requiresImage && t.configured && t.aspectRatios?.includes("9:16")) ??
                              tools.find(
                                (t) =>
                                  t.requiresImage &&
                                  t.configured &&
                                  t.characterReference,
                              ) ??
                              tools.find(
                                (t) =>
                                  t.kind === "video" && !t.requiresVideo &&
                                  t.requiresImage &&
                                  t.configured,
                              )!;
                            setPortraitOnly(false);
                            setStartingImage("");
                            setFrameId(asset.id);
                            setKind("video");
                            setRatio("9:16");
                            setSelectedModels((previous) => ({
                              ...previous,
                              video: video.id,
                            }));
                            setDrafts((prev) => ({ ...prev, video: "" }));
                            setTab("create");
                          }}
                        >
                          Animate image
                        </button>
                      )}
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (assetKind) {
                          setPortraitOnly(false);
                          setKind(assetKind);
                          if (statusTool && !statusTool.voices)
                            setSelectedModels((previous) => ({
                              ...previous,
                              [assetKind]: statusTool.id,
                            }));
                        }
                        const nextAudio =
                          asset.speech?.kind ??
                          (statusTool?.voices ? "speech" : "music");
                        if (assetKind === "audio") {
                          setAudioMode(nextAudio);
                          if (nextAudio !== "music")
                            setVoiceModel(savedGenerationModel(asset.model));
                          if (asset.speech?.voice) setVoice(asset.speech.voice);
                          if (asset.speech?.speakers)
                            setCast(
                              new Map(
                                asset.speech.speakers.map((s) => [
                                  s.name,
                                  s.voice,
                                ]),
                              ),
                            );
                        }
                        setDrafts((prev) => ({
                          ...prev,
                          [assetKind === "audio"
                            ? nextAudio
                            : (assetKind ?? draftKey)]: asset.prompt,
                        }));
                        setTab("create");
                      }}
                    >
                      Reuse prompt
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          {cursor && (
            <button
              className={styles.loadMore}
              disabled={loading}
              onClick={() => void loadMore()}
            >
              Load more creations
            </button>
          )}
        </section>
      </div>
    </section>
  );
}
