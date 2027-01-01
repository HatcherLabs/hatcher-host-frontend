import type { ChatCreateKind, ChatCreateTool, ChatTurn } from "./direct-chat";

export interface StudioAsset extends ChatTurn {
  speech?: {
    kind: "speech" | "dialogue";
    voice?: string;
    speakers?: { name: string; voice: string }[];
  };
  conversationId: string;
  createdAt: string;
}

export const STUDIO_TOOLS: Record<ChatCreateKind, string> = {
  image: "seedream_image",
  video: "seedance_video",
  audio: "suno_audio",
};

export function studioKind(model: string): ChatCreateKind | null {
  const match = /^media\/(image|video|audio)\/[^/]+\/[^/]+$/.exec(model);
  if (match) return match[1] as ChatCreateKind;
  return (
    (Object.keys(STUDIO_TOOLS) as ChatCreateKind[]).find(
      (kind) => model === `media/${STUDIO_TOOLS[kind]}`,
    ) ?? null
  );
}

/** Only render media URLs from saved generation output, never arbitrary markup. */
export function studioMediaUrls(response: string): string[] {
  return [
    ...new Set(
      Array.from(response.matchAll(/!\[[^\]]*\]\(([^\s]+)\)/g), (match) => match[1]),
    ),
  ].filter(
    (url) =>
      /^\/chat\/create\/content\/[0-9a-f-]{36}$/i.test(url) ||
      /^https:\/\//i.test(url) ||
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url),
  );
}

export interface GenerationModel extends ChatCreateTool {
  kind: ChatCreateKind;
  description?: string;
  provider?: string;
  default?: boolean;
  requiredAiCredits?: number;
  maxPromptChars?: number;
  aspectRatios?: string[];
  characterReference?: boolean;
  requiresImage?: boolean;
  requiresVideo?: boolean;
  supportsReference?: boolean;
  durations?: number[];
  resolutions?: string[];
  audioConfigurable?: boolean;
  instrumental?: boolean;
  voices?: string[];
  defaultVoice?: string;
  minPromptChars?: number;
  parameters?: { resolution?: string; duration?: string; duration_seconds?: number };
}

/** Allow the UI to roll out alongside older APIs without pretending new models exist. */
export function generationModels(config: {
  models?: GenerationModel[];
  tools: ChatCreateTool[];
}): GenerationModel[] {
  return (config.models ?? []).filter((model) => model.id.startsWith("venice/"));
}

export function savedGenerationModel(model: string): string {
  if (model === "media/seedream_image") return "bytedance-seed/seedream-4.5";
  return model.replace(/^media\/(?:(?:image|video|audio)\/)?/, "");
}

/** Private Canvas output must use authenticated media loading in every preview surface. */
export function privateCanvasMedia(model: string, response: string) {
  const kind = studioKind(model);
  if (!kind) return [];
  return studioMediaUrls(response)
    .filter((path) => /^\/chat\/create\/content\/[0-9a-f-]{36}$/i.test(path))
    .map((path) => ({ kind, path }));
}
