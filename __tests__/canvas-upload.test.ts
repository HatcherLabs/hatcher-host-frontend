import { expect, it } from "vitest";
import {
  checkUpload,
  preparePhoto,
  prepareRecording,
  uploadLimit,
  speechWave,
} from "@/lib/canvas-upload";
it("accepts files through 20 MiB and rejects empty and oversized files", async () => {
  expect(uploadLimit).toBe(20971520);
  expect(() => checkUpload(new Blob())).toThrow("empty");
  expect(() =>
    checkUpload(new Blob([new Uint8Array(uploadLimit)])),
  ).not.toThrow();
  const file = new File([new Uint8Array(uploadLimit + 1)], "photo.heic", {
    type: "image/heic",
  });
  await expect(preparePhoto(file)).rejects.toThrow("20 MiB");
  await expect(prepareRecording(file)).rejects.toThrow("20 MiB");
});
it("keeps the short PCM duration and full ten-minute speech payload within the existing API budget", async () => {
  const short = speechWave(new Float32Array(32000), false);
  expect(short.size).toBe(64044);
  const long = speechWave(new Float32Array(12625 * 600), true);
  expect(long.size).toBe(3840060);
  const header = new DataView(await long.arrayBuffer());
  expect(header.getUint32(48, true)).toBe(12625 * 600);
  expect(header.getUint32(24, true)).toBe(12625);
});
