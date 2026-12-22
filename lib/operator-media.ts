import type { OperatorMediaScope } from "./api/types";

export function operatorMediaScope(
  tool: string,
  kind?: string,
): OperatorMediaScope | null {
  if (tool === "hatcher_upload_media_reference") return "reference";
  if (tool === "hatcher_create_media_download") return "download";
  if (tool !== "hatcher_generate_media") return null;
  if (kind === "audio") return "music";
  return kind === "image" || kind === "video" ? "visual" : null;
}

export const mediaPermissions = {
  visual: {
    label: "images and videos",
    models: "All image and video models",
    description:
      "This client can spend AI Credits to generate images and videos in any of your Canvas conversations.",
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
