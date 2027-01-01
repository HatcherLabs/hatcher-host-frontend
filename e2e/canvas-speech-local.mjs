// Run with A=/path/to/apps/api node e2e/operator-media-local.mjs (esbuild from API).
// Real Canvas, synthetic API and audio. No external traffic or provider requests.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
const root = fileURLToPath(new URL("../", import.meta.url));
const { build } = createRequire(process.env.A + "/package.json")("esbuild");
const mocks = `
export const Link='a',DEFAULT_CHAT_MODEL='chat';
const params=new URLSearchParams('kind=audio');
export const useSearchParams=()=>params;
const demo={kind:'audio',provider:'venice',configured:true,statusCheckAiCredits:0};
const tts={...demo,id:'venice/elevenlabs-tts-v3',label:'ElevenLabs v3',voices:['Aria','Roger','Sarah'],defaultVoice:'Aria',maxPromptChars:5000};
const assets=[];
window.orders=[];
window.quotes=[];
export async function chatRequest(path,opts){
const body=JSON.parse(opts?.body||'{}');
switch(path){
case '/create/config?videoInputs=1&speech=1':return {tools:[],models:[
{...demo,kind:'video',id:'venice/wide',label:'Wide',default:true,aspectRatios:['16:9'],estimatedAiCredits:10},
{...demo,kind:'video',id:'venice/tall',label:'Vertical',aspectRatios:['16:9','9:16'],estimatedAiCredits:12},
{...demo,id:'venice/music',label:'Music',estimatedAiCredits:5}],speechModels:[tts]};
case '/account':return {walletBalance:500};
case '/models':return {models:[{id:'chat'}]};
case '/studio/library':return {assets};
case '/conversations':return {id:'chat'};
case '/create/quote':window.quotes.push(body);return {estimated:7,required:7};
case '/create':window.orders.push(body);const turn={id:body.requestId,model:'media/audio/'+body.model,prompt:body.prompt,response:'![Generated audio](/chat/create/content/'+body.requestId+')',status:'completed',createdAt:new Date().toISOString()};assets.unshift(turn);return {turn,done:true};
default:throw new Error(path);
}}
export const loadCanvasMedia=async()=>new Blob([],{type:'audio/mpeg'});
export function downloadCanvasMedia(){}
`;
const bundle = await build({
  absWorkingDir: root,
  bundle: true,
  write: false,
  outfile: "test.js",
  stdin: {
    contents: `import {createRoot} from 'react-dom/client';import Page from './components/chat/StudioWorkspace'; createRoot(document.querySelector('#root')).render(<Page guest={false} onMenu={()=>{}} onPlans={()=>{}} onAccountChange={()=>{}} onBusyChange={()=>{}}/>);`,
    resolveDir: root,
    loader: "tsx",
  },
  jsx: "automatic",
  alias: { "@": root },
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "fixture",
      setup(b) {
        b.onResolve(
          {
            filter:
              /^(next\/navigation|@\/lib\/(direct-chat|canvas-media)|@\/i18n\/routing|@\/components\/agents\/HermesApprovals)$/,
          },
          () => ({ path: "mock", namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          contents: mocks,
          loader: "tsx",
          resolveDir: root,
        }));
      },
    },
  ],
});
const browser = await chromium.launch();
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.route("**/*", (r) =>
      r.request().url() === "https://localhost/"
        ? r.fulfill({ contentType: "text/html", body: "<html></html>" })
        : r.abort(),
    );
    await page.goto("https://localhost/");
    page.setDefaultTimeout(4000);
    page.on("pageerror", (err) => console.error(err.message));
    await page.setContent(
      '<style>*{box-sizing:border-box}body{margin:0}#root{display:flex;flex-direction:column;height:100dvh}</style><div id="root"></div>',
    );
    for (const f of bundle.outputFiles)
      if (f.path.endsWith(".css")) await page.addStyleTag({ content: f.text });
      else await page.addScriptTag({ content: f.text });
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("Speech").click();
    await page.locator("textarea").fill("Bună seara!");
    await page.getByLabel(/^Voice/).selectOption("Roger");
    await button("Generate speech").click();
    await page.getByText("Saved to your library.").waitFor();
    await button("Dialogue").click();
    await page.locator("textarea").fill("No speaker");
    assert(await button("Generate dialogue").isDisabled());
    await button("Try an example").click();
    await page.getByLabel("Voice for Mira").selectOption("Sarah");
    await page.getByLabel("Voice for Leo").selectOption("Roger");
    await button("Generate dialogue").click();
    await page.getByText("Saved to your library.").waitFor();
    const orders = await page.evaluate(() => window.orders);
    assert.equal(orders.length, 2);
    assert.equal(orders[0].voice, "Roger");
    assert.equal(orders[0].prompt, "Bună seara!");
    assert.deepEqual(orders[1].speakers, [
      { name: "Mira", voice: "Sarah" },
      { name: "Leo", voice: "Roger" },
    ]);
    for (const body of orders) {
      assert.equal(body.maxCredits, 7);
      assert.equal(body.model, "venice/elevenlabs-tts-v3");
      assert.deepEqual(body.settings, {});
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await button("Speech").click();
    assert.equal(await page.locator("textarea").inputValue(), "Bună seara!");
    await button("Music").click();
    assert.equal(await page.locator("textarea").inputValue(), "");
    await button("Reuse prompt").first().click();
    assert.equal(await page.getByLabel("Voice for Mira").inputValue(), "Sarah");
    assert.equal(await page.getByLabel("Voice for Leo").inputValue(), "Roger");
    await button("Video").click();
    await page.getByRole("button",{name:/^9:16/}).click();
    assert.equal(await page.locator("#generation-model").inputValue(),"venice/tall");
    assert.equal(await page.getByLabel("Video format").inputValue(),"9:16");
    await page.waitForFunction(()=>window.quotes.at(-1)?.aspectRatio==="9:16");
    const area=page.getByRole("region",{name:"Canvas workspace"});
    await area.focus();
    await area.evaluate(e=>{e.scrollTop=0;});
    await page.keyboard.press("PageDown");
    await page.waitForFunction(()=>document.querySelector('[aria-label="Canvas workspace"]').scrollTop>0);
    assert.equal(await page.evaluate(()=>window.scrollY),0);
    await page.close();
    console.log("PASS", width);
  }
} finally {
  await browser.close();
}
