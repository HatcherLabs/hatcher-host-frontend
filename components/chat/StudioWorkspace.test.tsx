// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import StudioWorkspace from "./StudioWorkspace";

const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/direct-chat", () => ({
  chatRequest: request,
  DEFAULT_CHAT_MODEL: "chat",
}));
vi.mock("@/i18n/routing", () => ({ Link: "a" }));
const params = new URLSearchParams("view=library");
vi.mock("next/navigation", () => ({ useSearchParams: () => params }));

it("animates a library image in portrait with a separately uploaded character sheet", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const rootNode = document.createElement("div");
  const root = createRoot(rootNode);
  const source = {
    id: "saved-image",
    prompt: "Portrait",
    status: "completed",
    model: "media/seedream_image",
    response: "",
  };
  const config = {
    models: [
      {
        id: "venice/kling",
        label: "Kling",
        kind: "video",
        estimatedAiCredits: 100,
        configured: true,
        requiresImage: true,
        characterReference: true,
        aspectRatios: ["16:9", "9:16"],
      },
    ],
  };
  request.mockImplementation(async (path) => {
    if (path.startsWith("/create/config")) return config;
    if (path === "/studio/library")
      return { assets: [source], nextCursor: null };
    if (path === "/account") return { walletBalance: 150 };
    if (path === "/models") return { models: [{ id: "chat" }] };
    if (path === "/conversations") return { id: "conversation" };
    if (path === "/create")
      return {
        turn: { ...source, id: "video", model: "media/video/venice/kling" },
        done: false,
      };
    throw Error(path);
  });
  const button = (label: string) =>
    Array.from(rootNode.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === label,
    )!;
  try {
    await act(async () =>
      root.render(
        <StudioWorkspace
          guest={false}
          onMenu={vi.fn()}
          onPlans={vi.fn()}
          onBusyChange={vi.fn()}
          onAccountChange={vi.fn()}
        />,
      ),
    );
    await act(async () => button("Animate image").click());
    const inputs = rootNode.querySelectorAll("input[type=file]");
    expect(inputs).toHaveLength(3);
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn().mockResolvedValue({ width: 64, height: 64, close: vi.fn() }),
    );
    const loaded = new Promise<void>((resolve) => {
      const real = FileReader.prototype.readAsDataURL;
      vi.spyOn(FileReader.prototype, "readAsDataURL").mockImplementation(
        function (this: FileReader, blob) {
          this.addEventListener("loadend", () => resolve(), { once: true });
          real.call(this, blob);
        },
      );
    });
    Object.defineProperty(inputs[1], "files", {
      value: [new File(["sheet"], "character.png", { type: "image/png" })],
    });
    await act(async () => {
      inputs[1]!.dispatchEvent(new Event("change", { bubbles: true }));
      await loaded;
    });
    expect(button("Remove library frame")).toBeTruthy();
    expect(rootNode.textContent).toContain("@Element1");
    expect(rootNode.textContent).toContain("Scene references");
    await act(async () => button("Try an example").click());
    await act(async () => button("Generate video").click());
    const call = request.mock.calls.find(([path]) => path === "/create");
    expect(JSON.parse(call![1].body)).toMatchObject({
      sourceAssetId: "saved-image",
      aspectRatio: "9:16",
      characterImage: "data:image/png;base64,c2hlZXQ=",
    });
    await act(async () => button("Remove library frame").click());
    expect(button("Generate video").disabled).toBe(false);
    await act(async () => button("Generate video").click());
    const characterOnly = JSON.parse(
      request.mock.calls.filter(([path]) => path === "/create").at(-1)![1].body,
    );
    expect(characterOnly.characterImage).toBe("data:image/png;base64,c2hlZXQ=");
    expect(characterOnly.sourceAssetId).toBeUndefined();
    expect(characterOnly.sourceImage).toBeUndefined();
  } finally {
    await act(async () => root.unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllGlobals();
  }
});

it("requires a current quote and submits distinct priced video variations", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const node = document.createElement("div"),
    root = createRoot(node);
  params.set("kind", "video");
  params.delete("view");
  request.mockReset();
  request.mockImplementation(async (path) => {
    if (path.startsWith("/create/config"))
      return {
        models: [
          {
            id: "venice/clip",
            kind: "video",
            label: "Clip",
            configured: true,
            provider: "venice",
            estimatedAiCredits: 100,
            durations: [4, 8],
            resolutions: ["720p", "1080p"],
            audioConfigurable: true,
          },
        ],
      };
    if (path === "/studio/library") return { assets: [], nextCursor: null };
    if (path === "/account") return { walletBalance: 1000 };
    if (path === "/models") return { models: [{ id: "chat" }] };
    if (path === "/conversations") return { id: "c" };
    if (path === "/create/quote") return { estimated: 300, required: 300 };
    if (path === "/create")
      return {
        done: false,
        turn: {
          id: crypto.randomUUID(),
          status: "generating",
          model: "media/video/venice/clip",
          response: "",
        },
      };
    throw Error(path);
  });
  try {
    await act(async () =>
      root.render(
        <StudioWorkspace
          guest={false}
          onMenu={vi.fn()}
          onPlans={vi.fn()}
          onBusyChange={vi.fn()}
          onAccountChange={vi.fn()}
        />,
      ),
    );
    const button = (name: string) =>
      Array.from(node.querySelectorAll("button")).find(
        (b) => b.textContent?.trim() === name,
      )!;
    await act(async () => button("Try an example").click());
    for (const [name, value] of Object.entries({
      Duration: "8",
      Resolution: "1080p",
      Outputs: "2",
      "Video sound": "true",
    })) {
      const select = Array.from(node.querySelectorAll("label"))
        .find((l) => l.textContent?.startsWith(name))!
        .querySelector("select")!;
      await act(async () => {
        select.value = value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
    }
    expect(button("Generate video").disabled).toBe(true);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 420));
    });
    await act(async () => button("Generate video").click());
    const calls = request.mock.calls
      .filter(([path]) => path === "/create")
      .map(([, options]) => JSON.parse(options.body));
    expect(calls).toHaveLength(2);
    expect(calls[0].requestId).not.toBe(calls[1].requestId);
    expect(calls[0]).toMatchObject({
      maxCredits: 300,
      settings: { seconds: 8, resolution: "1080p", audio: true },
    });
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
    params.delete("kind");
    params.set("view", "library");
  }
});
it("quotes and edits the original library image, keeping its ID out of the video workflow", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const node = document.createElement("div"),
    root = createRoot(node);
  params.set("view", "library");
  params.set("kind", "image");
  request.mockReset();
  const source = {
    id: "owned-photo",
    prompt: "Photo",
    status: "completed",
    model: "media/seedream_image",
    response: "",
  };
  const editor = {
    kind: "image",
    provider: "venice",
    requiresImage: true,
    id: "venice/grok-imagine-edit",
    label: "Grok",
    parameters: { resolution: "1K" },
    configured: true,
    estimatedAiCredits: 33,
  };
  request.mockImplementation(async (path) => {
    if (path.startsWith("/create/config")) return { models: [editor] };
    if (path === "/studio/library")
      return { assets: [source], nextCursor: null };
    if (path === "/models") return { models: [{ id: "chat" }] };
    if (path === "/account") return { walletBalance: 100 };
    if (path === "/create/quote") return { estimated: 33, required: 33 };
    if (path === "/conversations") return { id: "conversation" };
    if (path === "/create")
      return { turn: { ...source, id: "edit" }, done: true };
    throw Error(path);
  });
  const button = (label: string) =>
    Array.from(node.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === label,
    )!;
  try {
    await act(async () =>
      root.render(
        <StudioWorkspace
          guest={false}
          onMenu={vi.fn()}
          onPlans={vi.fn()}
          onBusyChange={vi.fn()}
          onAccountChange={vi.fn()}
        />,
      ),
    );
    expect(button("Animate image")).toBeUndefined();
    await act(async () => button("Edit image").click());
    await act(async () => button("Try an example").click());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 450));
    });
    await act(async () => button("Apply changes").click());
    for (const path of ["/create/quote", "/create"]) {
      const body = JSON.parse(
        request.mock.calls.find((c) => c[0] === path)![1].body,
      );
      expect(body).toMatchObject({
        model: editor.id,
        sourceAssetId: source.id,
      });
      expect(body.settings.resolution).toBeUndefined();
    }
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});

it("quotes an MP4 only with the selected clip mode and requires a character for motion transfer", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const node = document.createElement("div"),
    root = createRoot(node);
  params.set("kind", "video");
  params.delete("view");
  request.mockReset();
  request.mockImplementation(async (path) => {
    if (path.startsWith("/create/config"))
      return {
        models: [
          {
            id: "venice/normal",
            label: "Normal",
            kind: "video",
            provider: "venice",
            configured: true,
            default: true,
          },
          {
            id: "venice/motion",
            label: "Motion",
            kind: "video",
            provider: "venice",
            configured: true,
            requiresVideo: true,
            requiresImage: true,
          },
          {
            id: "venice/edit",
            label: "Edit",
            kind: "video",
            provider: "venice",
            configured: true,
            requiresVideo: true,
          },
        ],
      };
    if (path === "/studio/library") return { assets: [] };
    if (path === "/account") return { walletBalance: 1000 };
    if (path === "/models") return { models: [{ id: "chat" }] };
    if (path === "/conversations") return { id: "conversation" };
    if (path === "/create/quote") return { estimated: 790, required: 790 };
    if (path === "/create")
      return {
        done: false,
        turn: {
          id: "job",
          status: "generating",
          model: "media/video/venice/edit",
          response: "",
        },
      };
    throw Error(path);
  });
  const click = (label: string) =>
    act(async () =>
      Array.from(node.querySelectorAll("button"))
        .find((b) => b.textContent === label)!
        .click(),
    );
  try {
    await act(async () =>
      root.render(
        <StudioWorkspace
          guest={false}
          onMenu={vi.fn()}
          onPlans={vi.fn()}
          onBusyChange={vi.fn()}
          onAccountChange={vi.fn()}
        />,
      ),
    );
    await click("Motion transfer");
    await click("Try an example");
    const file = node.querySelector<HTMLInputElement>(
      'input[accept*="video/mp4"]',
    )!;
    const select = async (data: string) => {
      Object.defineProperty(file, "files", {
        configurable: true,
        value: [new File([data], "clip.mp4", { type: "video/mp4" })],
      });
      await act(async () => {
        file.dispatchEvent(new Event("change", { bubbles: true }));
        await new Promise((r) => setTimeout(r, 60));
      });
    };
    await select("wrong");
    expect(node.textContent).toContain("Invalid MP4");
    const mp4 = "0000ftypisom00000000000000";
    await select(mp4);
    expect(node.textContent).toContain("Character photo");
    expect(request.mock.calls.some((c) => c[0] === "/create")).toBe(false);
    await click("Edit video");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 460));
    });
    await click("Generate video");
    for (const path of ["/create/quote", "/create"]) {
      const body = JSON.parse(
        request.mock.calls.filter((c) => c[0] === path).at(-1)![1].body,
      );
      expect(body.sourceVideo).toBe("data:video/mp4;base64," + btoa(mp4));
      expect(body.model).toBe("venice/edit");
      expect(body.sourceImage).toBeUndefined();
      if (path === "/create") expect(body.maxCredits).toBe(790);
    }
    expect(node.querySelector("video")).toBeNull();
    await click("Motion transfer");
    await select(mp4);
    await click("Remove clip");
    expect(node.querySelector("video")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
    params.delete("kind");
    params.set("view", "library");
  }
});

it.each([false,true])("quotes a script and switches to owned audio without reusing the voice price (dub=%s)", async (dub) => {
  request.mockReset(); params.set("view","library"); params.delete("kind");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const rootNode = document.createElement("div");
  const root = createRoot(rootNode);
  const source = {
    id: "saved-image",
    prompt: "Portrait",
    status: "completed",
    model: "media/seedream_image",
    response: "",
  };
  const config = {
    speechModels:[{id:"venice/elevenlabs-tts-v4-turbo",voices:["Roger"]}],
    models: [{id:"venice/video-dub",label:"Video Dub Model",kind:"video",provider:"venice",configured:true,requiresVideo:true},{id:"venice/lip-sync",label:"Lip Sync Avatar",kind:"video",provider:"venice",configured:true,requiresImage:true},
      {
        id: "venice/kling",
        label: "Kling",
        kind: "video",
        estimatedAiCredits: 100,
        configured: true,
        requiresImage: true,
        characterReference: true,
        aspectRatios: ["16:9", "9:16"],
      },
    ],
  };
  request.mockImplementation(async (path) => {
    if (path.startsWith("/create/config")) return config;
    if (path === "/studio/library")
      return { assets: [source,{...source,id:"track",model:"media/audio/venice/tts",prompt:"Saved voice"}], nextCursor: null };
    if(path==="/create/quote")return {estimated:80,required:80};
    if (path === "/account") return { walletBalance: 150 };
    if (path === "/models") return { models: [{ id: "chat" }] };
    if (path === "/conversations") return { id: "conversation" };
    if (path === "/create")
      return {
        turn: { ...source, id: "video", model: "media/video/venice/kling" },
        done: false,
      };
    throw Error(path);
  });
  const button = (label: string) =>
    Array.from(rootNode.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === label,
    )!;
  try {
    await act(async () =>
      root.render(
        <StudioWorkspace
          guest={false}
          onMenu={vi.fn()}
          onPlans={vi.fn()}
          onBusyChange={vi.fn()}
          onAccountChange={vi.fn()}
        />,
      ),
    );
    await act(async () => button("Animate image").click());

    await act(async()=>button(dub ? "Video Dub" : "Lip Sync").click());
    const mp4 = "0000ftypisom00000000000000";
    if (dub) {
      const file=rootNode.querySelector<HTMLInputElement>('input[accept*="video/mp4"]')!;
      Object.defineProperty(file,"files",{value:[new File([mp4],"dub.mp4",{type:"video/mp4"})]});
      await act(async()=>{file.dispatchEvent(new Event("change",{bubbles:true}));await new Promise(r=>setTimeout(r,90))});
    }
    await act(async()=>button("Try an example").click());
    await act(async()=>{await new Promise(r=>setTimeout(r,450))});
    const last=(url:string)=>JSON.parse(request.mock.calls.filter(([p])=>p===url).at(-1)![1].body);
    expect(last("/create/quote")).toMatchObject({lipVoice:"Roger",...(dub?{sourceVideo:"data:video/mp4;base64,"+btoa(mp4)}:{sourceAssetId:"saved-image"})});
    for(const [name,value] of [["Audio source","library"],["Saved audio","track"]]){
      const select=Array.from(rootNode.querySelectorAll("label")).find(l=>l.textContent?.startsWith(name))!.querySelector("select")!;
      await act(async()=>{select.value=value;select.dispatchEvent(new Event("change",{bubbles:true}))});
    }
    expect(button("Generate video").disabled).toBe(true);
    await act(async()=>{await new Promise(r=>setTimeout(r,450))});
    await act(async()=>button("Generate video").click());
    expect(last("/create")).toMatchObject({audioAssetId:"track",maxCredits:80,model:dub?"venice/video-dub":"venice/lip-sync"});
    expect(last("/create").lipVoice).toBeUndefined();
  }finally{await act(async()=>root.unmount());vi.unstubAllGlobals()}
});
