import type { OperatorMediaScope } from "./api/types";

export function operatorMediaScope(
  tool: string,
  kind?: string,
): OperatorMediaScope | null {
  if (tool === "hatcher_refresh_media_status") return "status";
  if (tool === "hatcher_transcribe_media") return "transcription";
  if (tool === "hatcher_create_conversation") return "conversation";
  if (tool === "hatcher_upload_media_reference") return "reference";
  if (tool === "hatcher_create_media_download") return "download";
  if (tool !== "hatcher_generate_media") return null;
  if (kind === "speech" || kind === "dialogue") return kind;
  if (kind === "audio") return "music";
  return kind === "image" || kind === "video" ? "visual" : null;
}

export const mediaPermissions = {
  status: {
    label: "free status checks",
    models: null,
    description:
      "Allow this client to refresh your existing hosted jobs without paying for another generation. Paid legacy checks still require individual approval.",
  },
  transcription: {
    label: "transcriptions",
    models: "Both transcription models",
    description:
      "This client can send your Canvas audio to the speech provider and spend AI Credits on transcription.",
  },
  conversation: {
    label: "empty conversations",
    models: null,
    description:
      "This client can create empty chats with any available model. This does not allow sending messages, generating media or spending AI Credits.",
  },
  visual: {
    label: "images and videos",
    models: "All image and video models",
    description:
      "This client can spend AI Credits to generate images and videos in any of your Canvas conversations.",
  },
  speech: {
    label: "speech generation",
    models: "All speech models",
    description:
      "This client can spend AI Credits to read text aloud with one voice in any of your Canvas conversations.",
  },
  dialogue: {
    label: "dialogue generation",
    models: "All dialogue models",
    description:
      "This client can spend AI Credits to create multi-voice dialogue in any of your Canvas conversations. The credit limit applies to all lines combined.",
  },
  music: {
    label: "music generation",
    models: "All music models",
    description:
      "This client can spend AI Credits to generate music in any of your Canvas conversations.",
  },
  reference: {
    label: "reference uploads",
    models: null,
    description:
      "This client can import attached JPEG or PNG images up to 2 MiB into any of your Canvas conversations. Uploads use no AI Credits.",
  },
  download: {
    label: "Canvas download links",
    models: null,
    description:
      "This client can create links to any of your saved Canvas media. Anyone with a link can open it for 10 minutes. Creating links uses no AI Credits.",
  },
} satisfies Record<
  OperatorMediaScope,
  { label: string; models: string | null; description: string }
>;
