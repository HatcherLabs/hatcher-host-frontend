// Run with A=/path/to/apps/api node e2e/operator-media-local.mjs (esbuild from API).
// Real approvals page, synthetic inbox. No external traffic or provider requests.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
const root = fileURLToPath(new URL("../", import.meta.url));
const { build } = createRequire(process.env.A + "/package.json")("esbuild");
const cases = [
  ["music", "generate_media", "music generation"],
  ["speech", "generate_media", "speech generation"],
  ["dialogue", "generate_media", "dialogue generation"],
  ["reference", "upload_media_reference", "reference uploads"],
  ["download", "create_media_download", "Canvas download links"],
  ["visual", "generate_media", "images and videos"],
  [null, "create_file_download", null],
];
const mocks = `
export const useAuth=()=>({isAuthenticated:true}), useSearchParams=()=>new URLSearchParams(), useRouter=()=>({}), Link='a';
export const HermesApprovals=()=>null,useHermesApprovals=()=>({prompts:[]});
const ok=data=>Promise.resolve({success:true,data});
const fixture=${JSON.stringify(cases)}; const actions=fixture.map(([scope,name],i)=>({
 id:String(i),tool:'hatcher_'+name,status:'pending',createdAt:new Date().toISOString(),
 principalId:'oauth:demo',principalLabel:'Demo',argumentsPreview: name==='generate_media'?
 {kind:scope==='music'?'audio':scope==='visual'?'video':scope,model:'venice/demo'}:{assetId:'example'}
}));
let mediaGrants=[];
const empty=()=>ok({actions:[],grants:[],summary:{pending:0,activeGrants:0}});
export const api={
 getMyAgents:()=>ok([]),getMcpActionInbox:empty,getCommerceActionInbox:empty,
 getAutomationPolicy:()=>ok({policy:{operatorMode:'ask'}}),
 getOperatorActionInbox:()=>ok({actions,mediaGrants,summary:{pending:actions.filter(a=>a.status==='pending').length}}),
 getOperatorActionPayload:id=>ok({arguments:actions[id].argumentsPreview}),
 approveOperatorMedia:(id,rules)=>{if(rules.scope!==fixture[id][0]) throw new Error("Wrong scope");actions[id].status='approved';mediaGrants.push({...actions[id],...rules});return ok({})},
 revokeOperatorMedia:id=>{mediaGrants=mediaGrants.filter(g=>g.id!==id);return ok({})}
};`;
const bundle = await build({
  absWorkingDir: root,
  bundle: true,
  write: false,
  outfile: "test.js",
  stdin: {
    contents: `import {createRoot} from 'react-dom/client';import Page from './app/[locale]/dashboard/approvals/page'; createRoot(document.querySelector('#root')).render(<Page/>);`,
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
              /^(next\/navigation|@\/lib\/(api|auth-context)|@\/i18n\/routing|@\/components\/agents\/HermesApprovals)$/,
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
    await page.route("**/*", (r) => r.abort());
    page.setDefaultTimeout(4000);
    page.on("pageerror", (err) => console.error(err.message));
    await page.setContent(
      '<style>*{box-sizing:border-box}body{margin:0}</style><div id="root"></div>',
    );
    for (const f of bundle.outputFiles)
      if (f.path.endsWith(".css")) await page.addStyleTag({ content: f.text });
      else await page.addScriptTag({ content: f.text });
    for (const [i, [scope, tool, label]] of cases.entries()) {
      const row = page
        .locator("article")
        .filter({ hasText: "hatcher_" + tool })
        .filter({
          hasText:
            tool === "generate_media"
              ? scope === "music"
                ? "audio"
                : scope === "visual" ? "video" : scope
              : "",
        });
      await row.getByText("Review complete request").click();
      await row.getByRole("button", { name: "Approve once" }).waitFor();
      if (!scope) {
        assert.equal(await row.getByRole("checkbox").count(), 0);
        continue;
      }
      const box = row.getByLabel("Allow future " + label + " from Demo");
      assert.equal(await box.isChecked(), false);
      await box.check();
      if (tool === "generate_media") {
        await row.getByLabel("Only venice/demo").check();
        await row.getByLabel("Credits per generation").fill("12");
        await row.getByLabel("Credits per UTC day").fill("36");
      } else assert.equal(await row.getByRole("textbox").count(), 0);
      if (scope === "download")
        await row.getByText(/Anyone with a link/).waitFor();
      await row.getByText("Approve and allow future " + label).click();
      const grant = page
        .locator("article")
        .filter({ hasText: "Automatic " + label + " · Demo" });
      await grant.waitFor();
      if (tool === "generate_media")
        assert.match(
          await grant.innerText(),
          /12 credits per generation.*36 credits per UTC day/,
        );
      assert.equal(
        await page.getByText("Revoke automatic approval").count(),
        i + 1,
      );
    }
    await page
      .locator("article")
      .filter({ hasText: "Automatic music generation" })
      .getByText("Revoke automatic approval")
      .click();
    await page
      .getByText("Automatic music generation · Demo")
      .waitFor({ state: "detached" });
    assert.equal(await page.getByText("Revoke automatic approval").count(), 5);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    console.log("PASS", width);
    await page.close();
  }
} finally {
  await browser.close();
}
