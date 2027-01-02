export const videoLimit = 250 * 1024 * 1024;
export const audioLimit = 100 * 1024 * 1024;
export const uploadLimit = 50 * 1024 * 1024;
export const imageTypes =
  "image/png,image/jpeg,image/heic,image/heif,.heic,.heif";
const photoLimit = 2 * 1024 * 1024;
export function checkUpload(file: Blob, limit = uploadLimit) {
  if (!file.size) throw new Error("This file is empty. Choose another file.");
  if (file.size > limit)
    throw new Error(`File too large. Choose a file up to ${limit / 1048576} MiB.`);
}
function dataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(new Error("Cannot read this file. Select it again."));
    reader.readAsDataURL(file);
  });
}

export async function preparePhoto(file: File, max = photoLimit) {
  checkUpload(file);
  const heic =
    /^image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
  if (!heic && !/^image\/(png|jpeg)$/.test(file.type))
    throw new Error("Choose a JPEG, PNG, HEIC or HEIF photo.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    if (!heic)
      throw new Error("Couldn’t open this photo. Try a different JPEG or PNG.");
    try {
      const { heicTo } = await import("heic-to/csp");
      bitmap = await heicTo({ blob: file, type: "bitmap" });
    } catch {
      throw new Error(
        "Couldn’t convert this HEIC photo. Export it as JPEG and try again.",
      );
    }
  }
  const canvas = document.createElement("canvas");
  try {
    const edge = Math.max(bitmap.width, bitmap.height);
    if (!heic && file.size <= max && edge <= 4096) return await dataUrl(file);
    const ctx = canvas.getContext("2d");
    if (!ctx)
      throw new Error("Photo processing is unavailable. Try another browser.");
    const png = file.type === "image/png";
    let scale = Math.min(1, 2560 / edge);
    for (let n = 0; n < 9; n++) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(
          resolve,
          png ? "image/png" : "image/jpeg",
          Math.max(0.74, 0.91 - n * 0.06),
        ),
      );
      if (blob && blob.size <= max) return await dataUrl(blob);
      scale *= 0.74;
    }
    throw new Error("Couldn’t compress this photo. Try a smaller image.");
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0;
  }
}

// Keep the existing wire format and price the exact same recording we submit.
export async function prepareRecording(file: File, lip = false): Promise<File> {
  checkUpload(file, file.type.startsWith("video/") ? videoLimit : audioLimit);
  if (!lip && file.size <= 4 * 1024 * 1024 && !file.type.startsWith("video/"))
    return file;
  // Check container metadata before allocating a decoded track for large files.
  if (file.size > 20 * 1024 * 1024) {
    const {Input, BlobSource, ALL_FORMATS} = await import("mediabunny");
    const input = new Input({source: new BlobSource(file),formats: ALL_FORMATS});
    try {
      const track = await input.getPrimaryAudioTrack();
      if (!track) throw new Error("Choose a recording with an audio track.");
      if (await track.computeDuration() > 600) throw new Error("Choose a recording up to 10 minutes.");
    } finally { input.dispose(); }
  }
  const context = new OfflineAudioContext(1, 1, 16000);
  const track = await context
    .decodeAudioData(await file.arrayBuffer())
    .catch(() => {
      throw new Error("Couldn’t read this audio track. Try MP3, M4A or WAV.");
    });
  if (lip && (track.duration > 30 || track.duration < 2)) throw new Error("Choose 2–30 seconds of speech.");
  if (track.duration > 600 || !track.length)
    throw new Error("Choose a recording up to 10 minutes.");
  // PCM for short clips. For longer speech use 25 IMA blocks per
  // second, so the final block cannot change the whole-second quote.
  const compressed = track.length * 2 + 44 > 4194304;
  const rate = compressed ? 12625 : 16000;
  const length = Math.ceil((track.length * rate) / track.sampleRate);
  const render = new OfflineAudioContext(1, length, rate);
  const source = render.createBufferSource();
  source.buffer = track;
  source.connect(render.destination);
  source.start();
  const mono = (await render.startRendering()).getChannelData(0);
  return speechWave(mono, compressed);
}

// Microsoft IMA ADPCM, mono, 256 bytes = 1 predictor and 504 deltas.
const steps = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45,
  50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230,
  253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963,
  1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327,
  3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442,
  11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794,
  32767,
];
const changes = [-1, -1, -1, -1, 2, 4, 6, 8];
export function speechWave(mono: Float32Array, compressed: boolean) {
  const size = compressed
    ? Math.ceil(mono.length / 505) * 256
    : mono.length * 2;
  const start = compressed ? 60 : 44;
  if (!size || start + size > 4194304)
    throw new Error("Choose a shorter recording.");
  const bytes = new Uint8Array(start + size);
  const view = new DataView(bytes.buffer);
  const word = (i: number, v: number) => view.setUint16(i, v, true);
  const dword = (i: number, v: number) => view.setUint32(i, v, true);
  const tag = (i: number, v: string) =>
    bytes.set(new TextEncoder().encode(v), i);
  tag(0, "RIFF");
  dword(4, bytes.length - 8);
  tag(8, "WAVEfmt ");
  dword(16, compressed ? 20 : 16);
  word(20, compressed ? 17 : 1);
  word(22, 1);
  dword(24, compressed ? 12625 : 16000);
  dword(28, compressed ? 6400 : 32000);
  word(32, compressed ? 256 : 2);
  word(34, compressed ? 4 : 16);
  tag(start - 8, "data");
  dword(start - 4, size);
  const sample = (i: number) =>
    Math.round(32767 * Math.max(-1, Math.min(1, mono[i] ?? 0)));
  if (!compressed) {
    for (let i = 0; i < mono.length; i++)
      view.setInt16(start + i * 2, sample(i), true);
  } else {
    word(36, 2);
    word(38, 505);
    tag(40, "fact");
    dword(44, 4);
    dword(48, mono.length);
    let index = 0;
    for (let i = 0, pos = start; i < mono.length; i += 505, pos += 256) {
      let prediction = sample(i);
      view.setInt16(pos, prediction, true);
      bytes[pos + 2] = index;
      for (let j = 0; j < 504; j++) {
        const diff = sample(i + 1 + j) - prediction;
        const step = steps[index];
        const code = Math.min(7, Math.floor((Math.abs(diff) * 4) / step));
        const delta =
          (step >> 3) +
          (code & 4 ? step : 0) +
          (code & 2 ? step >> 1 : 0) +
          (code & 1 ? step >> 2 : 0);
        prediction = Math.max(
          -32768,
          Math.min(32767, prediction + (diff < 0 ? -delta : delta)),
        );
        index = Math.min(88, Math.max(0, index + changes[code]));
        bytes[pos + 4 + (j >> 1)] |=
          (code | (diff < 0 ? 8 : 0)) << ((j & 1) * 4);
      }
    }
  }
  return new File([bytes], "recording.wav", { type: "audio/wav" });
}

export const clipWireLimit = 3 * 1024 * 1024;
export async function prepareClip(file: File, progress: (percent: number) => void) {
  checkUpload(file, videoLimit);
  const type = file.type;
  if (!["video/mp4","video/quicktime","video/webm"].includes(type))
    throw new Error("Choose an MP4, MOV or WebM clip.");
  if (type === "video/mp4" && file.size <= clipWireLimit) {
    if (file.size < 24) throw new Error("Invalid MP4. Try another export.");
    const data = await dataUrl(file);
    if (atob(data.split(",")[1].slice(0,32)).slice(4,8) !== "ftyp")
      throw new Error("Invalid MP4. Try another export.");
    return data;
  }
  const {Input, BlobSource, ALL_FORMATS, Output, Mp4OutputFormat, BufferTarget, Conversion} = await import("mediabunny");
  const input = new Input({source: new BlobSource(file),formats: ALL_FORMATS});
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error("The file has no video track.");
    const seconds = await video.computeDuration();
    if (!(seconds > 0) || seconds > 60) throw new Error("Use a short clip up to 60 seconds for conversion. Model limits may be shorter.");
    const [width,height] = await Promise.all([video.getDisplayWidth(),video.getDisplayHeight()]);
    const audio = await input.getPrimaryAudioTrack();
    for (const factor of [1,0.65]) {
      const rate = Math.floor(Math.min(8000000, (clipWireLimit * 7 / seconds - (audio ? 128000 : 0))) * factor);
      const scale = Math.min(1,(rate < 900000 ? 960 : 1280) / Math.max(width,height));
      const target = new BufferTarget();
      const output = new Output({format:new Mp4OutputFormat(),target});
      const conversion = await Conversion.init({
        input,output,tracks:"primary",tags:{},
        video:{codec:"avc",forceTranscode:true,bitrate:rate,
          width:Math.max(2,2*Math.round(width*scale/2)),height:Math.max(2,2*Math.round(height*scale/2)),fit:"contain"},
        audio: audio && await audio.getCodec() !== "aac" ? {codec:"aac",bitrate:96000} : {},
        showWarnings:false,
      });
      if (!conversion.isValid || !conversion.utilizedTracks.includes(video) || (audio && !conversion.utilizedTracks.includes(audio)))
        throw new Error("This browser cannot convert this format. Try a recent Chrome or Safari, or upload an MP4 up to 3 MiB.");
      conversion.onProgress = (part) => progress(Math.round(part * 100));
      await conversion.execute();
      if (target.buffer && target.buffer.byteLength <= clipWireLimit)
        return dataUrl(new Blob([target.buffer],{type:"video/mp4"}));
    }
    throw new Error("The compressed clip is still too large. Trim the video and try again.");
  } finally { input.dispose(); }
}

export async function prepareLipAudio(file: File) {
  return dataUrl(await prepareRecording(file,true));
}
