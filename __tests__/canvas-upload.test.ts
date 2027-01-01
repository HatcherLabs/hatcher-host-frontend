import { expect, it } from "vitest";
import {
  checkUpload,
  preparePhoto,
  prepareRecording,
  uploadLimit, audioLimit, videoLimit, prepareClip,
  speechWave,
} from "@/lib/canvas-upload";
it("accepts files through 50 MiB and rejects empty and oversized files", async () => {
  expect(uploadLimit).toBe(52428800);
  expect(() => checkUpload(new Blob())).toThrow("empty");
  expect(() =>
    checkUpload(new Blob([new Uint8Array(uploadLimit)])),
  ).not.toThrow();
  const file = new File([new Uint8Array(uploadLimit + 1)], "photo.heic", {
    type: "image/heic",
  });
  await expect(preparePhoto(file)).rejects.toThrow("50 MiB");
  expect(audioLimit).toBe(104857600);
  expect(videoLimit).toBe(262144000);
  for (const [type,size] of [["audio/wav",audioLimit],["video/mp4",videoLimit]] as const) {
    expect(() => checkUpload({size} as Blob,size)).not.toThrow();
    await expect(prepareRecording({size:size+1,type} as File)).rejects.toThrow("too large");
  }
  await expect(prepareClip({size:videoLimit+1,type:"video/mp4"} as File,()=>{})).rejects.toThrow("250 MiB");
  await expect(prepareClip(new File(["bad"],"bad.mp4",{type:"video/mp4"}),()=>{})).rejects.toThrow("Invalid MP4");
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
