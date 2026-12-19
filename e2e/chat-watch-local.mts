import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
const A = process.env.A!,
  F = process.env.F!,
  req = createRequire(A + "/package.json");
assert.equal(
  process.env.DATABASE_URL,
  "postgresql://postgres@127.0.0.1:15587/postgres",
);
const { db } = await import(A + "/src/lib/db.ts");
const { watchRoutes } = await import(A + "/src/routes/chat-watch.ts");
const { checkWatches } = await import(A + "/src/services/chat-watch.ts");
const { notificationRoutes } = await import(A + "/src/routes/notifications.ts");
const app = req("fastify")();
const owner = randomUUID(),
  id = randomUUID(),
  turnId = randomUUID();
const turn = {
  id: turnId,
  model: "fixture",
  prompt: "Lista?",
  response: "Vezi https://example.org/a sau https://example.org/b",
  status: "completed",
  creditsReserved: 0,
};
process.env.CHAT_WATCH_USER_ID = owner;
await db.user.create({
  data: {
    id: owner,
    username: owner,
    directConversations: {
      create: { id, model: "fixture", title: "Test", turns: { create: turn } },
    },
  },
});
app.decorate("authenticate", async (r) => {
  r.user = { sub: r.headers.other ? "other" : owner };
});
let body = "Mai târziu",
  status = 200;
const reader = async (url) => ({
  status,
  body,
  finalUrl: url,
  headers: { "content-type": "text/html" },
});
await app.register(watchRoutes, { prefix: "/chat", reader });
await app.register(notificationRoutes, { prefix: "/notifications" });
await app.ready();
const entry = `import React from "react";import {createRoot} from "react-dom/client";import ChatPage from "./app/[locale]/dashboard/chat/page";import {NotificationCenter} from "./components/ui/NotificationCenter";createRoot(document.querySelector("main")).render(<><NotificationCenter/><ChatPage/></>)`;
const mocks = `import messages from "./messages/ro.json";
export const useRouter=()=>({}),useLocale=()=>"ro",useTranslations=ns=>key=>messages[ns]?.[key]||key,useSearchParams=()=>new URLSearchParams(location.search),useAuth=()=>({user:{id:"local"},isAuthenticated:true}),useWorkspace=()=>null,Link="a",loginHrefForReturn=()=>"/",DEFAULT_CHAT_MODEL="fixture";
export default ()=>()=>null;
export const ChatHistory=()=>null,ChatPlanCatalog=()=>null,ChatHandoff=()=>null,ChatResultPanel=()=>null,RichMarkdown=({content})=><p>{content}</p>;
const get=async(path,opt={})=>(await fetch(path,{...opt,headers:{"Content-Type":"application/json"}})).json();
export const api={getNotifications:()=>get("/notifications/"),getUnreadNotificationCount:()=>get("/notifications/unread-count"),markNotificationsRead:async()=>({success:true})};
export const guestChatRequest=null,sendChat=null,chatRequest=async(path,opt)=>{
 if(path.endsWith("/watches")||path.startsWith("/watches/")){const result=await get("/chat"+path,opt);if(!result.success)throw Error(result.error);return result.data}
 return {watchEnabled:true,queued:[],walletBalance:20,tools:[],models:[],id:${JSON.stringify(id)},title:"Test",turns:[${JSON.stringify(turn)}],model:"fixture"};
};`;
const bundle = await req("esbuild").build({
  absWorkingDir: F,
  bundle: true,
  write: false,
  outfile: "out.js",
  stdin: { contents: entry, resolveDir: F, loader: "tsx" },
  jsx: "automatic",
  define: {
    "process.env.NEXT_PUBLIC_CHAT_WATCH_ENABLED": '"true"',
    "process.env.NODE_ENV": '"production"',
  },
  alias: { "@": F },
  plugins: [
    {
      name: "fixtures",
      setup(b) {
        b.onResolve(
          {
            filter:
              /^(next\/dynamic|next\/navigation|next-intl|@\/lib\/(api|auth-context|safe-redirect|direct-chat)|@\/i18n\/routing|.*\/(WorkspaceContext|ChatHistory|ChatHandoff|ChatResultPanel|ChatPlanCatalog|ArtifactRenderer|CanvasMedia|StudioWorkspace|ChatModelPicker))$/,
          },
          () => ({ path: "mock", namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          contents: mocks,
          loader: "tsx",
          resolveDir: F,
        }));
      },
    },
  ],
});
const { chromium } = req(F + "/node_modules/playwright");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(2800);
  page.on("pageerror", (e) => console.log("browser", e.message));
  await page.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.origin !== "http://fixture.local") return r.abort();
    if (u.pathname === "/dashboard/chat")
      return r.fulfill({
        contentType: "text/html",
        body:
          "<meta charset=utf-8><style>body{background:#121219;color:white;font:16px Arial;--bg-card:#222230;--text-secondary:#dadada}" +
          bundle.outputFiles.find((f) => f.path.endsWith(".css")).text +
          '</style><main></main><script src="/app.js"></script>',
      });
    if (u.pathname === "/app.js")
      return r.fulfill({
        contentType: "text/javascript",
        body: bundle.outputFiles.find((f) => f.path.endsWith(".js")).text,
      });
    const response = await app.inject({
      url: u.pathname,
      method: r.request().method(),
      ...(r.request().postData()
        ? { payload: JSON.parse(r.request().postData()) }
        : {}),
    });
    if (response.statusCode >= 400)
      console.log(u.pathname, response.statusCode, response.body.slice(0, 160));
    return r.fulfill({
      status: response.statusCode,
      body: response.body,
      contentType: "application/json",
    });
  });
  await page.goto("http://fixture.local/dashboard/chat?conversation=" + id);
  const click = async (label) =>
    page.getByRole("button", { name: label, exact: true }).click();
  const count = async (n) =>
    assert.equal(await db.notification.count({ where: { userId: owner } }), n);
  const tick = async (m, parallel = 1) => {
    const d = new Date(Date.now() + m * 60000);
    await Promise.all(
      Array.from({ length: parallel }, () => checkWatches(reader, () => d)),
    );
  };
  const start = async (kind = "text") => {
    await click("Anunță-mă când se schimbă");
    const modal = page.locator("dialog[open]");
    await modal.locator("select").first().selectOption("https://example.org/b");
    await modal.locator("select").last().selectOption(kind);
    await modal.locator("input:not([type])").fill("ab");
    assert(
      await modal
        .getByRole("button", { name: "Confirmă urmărirea" })
        .isDisabled(),
    );
    await modal.locator("input:not([type])").fill("lista beneficiarilor");
    assert(await modal.evaluate((e) => e.scrollWidth <= e.clientWidth));
    await click("Confirmă urmărirea");
    await modal.waitFor({ state: "hidden" });
  };
  await start();
  await page.getByText("Urmărire activă").waitFor();
  const row = await db.chatWatch.findFirst({ where: { turnId } });
  assert.equal(row.url, "https://example.org/b");
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: "/chat/watches/" + row.id + "/stop",
        headers: { other: "1" },
      })
    ).statusCode,
    403,
  );
  assert.deepEqual(
    (
      await app.inject({
        url: "/chat/conversations/" + id + "/watches",
        headers: { other: "1" },
      })
    ).statusCode,
    403,
  );
  await tick(31);
  await count(0);
  body = "Lista beneficiarilor";
  await tick(62);
  await count(0);
  status = 503;
  await tick(93);
  assert.equal(
    (await db.chatWatch.findUnique({ where: { id: row.id } })).state,
    "retry",
  );
  status = 200;
  await tick(124);
  await count(0);
  await tick(155, 2);
  await tick(200);
  await count(1);
  await page.reload();
  await page.getByText(/Schimbare confirmată/).waitFor();
  await page.locator("button[aria-haspopup=true]").first().click();
  assert.equal(
    await page.getByText("Sursa", { exact: true }).getAttribute("href"),
    row.url,
  );
  assert.equal(
    await page.getByText("Chat", { exact: true }).getAttribute("href"),
    "/dashboard/chat?conversation=" + id,
  );
  console.log(
    "PASS mobile create, isolation, unchanged, error, double confirmation, race, notification links",
  );
  await page.reload();
  await page.setViewportSize({ width: 1280, height: 850 });
  await db.chatWatch.updateMany({
    where: { turnId },
    data: { checked: new Date(0) },
  });
  await start();
  await page.getByText(/deja îndeplinită/).waitFor();
  await count(1);
  await start("link");
  await page.getByText("Urmărire activă").waitFor();
  await tick(31);
  body = '<a href="/news">Lista beneficiarilor</a>';
  await tick(62);
  await count(1);
  await tick(93);
  await count(2);
  await db.chatWatch.updateMany({
    where: { turnId },
    data: { checked: new Date(0) },
  });
  await page.reload();
  body = "waiting";
  await start();
  await click("Oprește");
  await page.getByText("Urmărire oprită").waitFor();
  await start();
  await tick(91 * 1440);
  await count(2);
  assert.equal(
    await db.chatWatch.count({ where: { turnId, state: "expired" } }),
    1,
  );
  assert.equal(
    await db.chatWatch.count({ where: { turnId, state: "stopped" } }),
    1,
  );
  console.log("PASS desktop already, link, stop, expiry");
} finally {
  await browser.close();
  await app.close();
  await db.user.delete({ where: { id: owner } });
  await db.$disconnect();
}
