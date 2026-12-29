import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const rootDirectory = "codex/Codex-6.ai-giftly";
const project = "prj_uBYTFFB7KQPi78IRgVRZ76mC2TSu";
const teamId = "team_K1oa0Ciwztl4zaQGq6DchBmB";
const domain = "giftly-nu-five.vercel.app";
const { GITHUB_SHA, VERCEL_TOKEN } = process.env;

// Read the committed tree only. Never upload the runner workspace or .env files.
function git(...args) {
  return execFileSync("git", args, {
    env: { PATH: process.env.PATH },
    maxBuffer: 32 * 1024 * 1024,
  });
}
const revision = git("rev-parse", "HEAD").toString().trim();
const files = git("ls-tree", "-rz", "--name-only", "HEAD", rootDirectory)
  .toString()
  .split("\0")
  .filter((file) => file && !/(^|\/)\.env(\.|$)/.test(file))
  .map((file) => ({
    file,
    encoding: "base64",
    data: git("show", "HEAD:" + file).toString("base64"),
  }));
if (!files.some((f) => f.file === rootDirectory + "/package.json")) {
  throw new Error("Giftly package.json missing");
}
console.log("Giftly:", revision, files.length, "files");
if (process.argv.includes("--dry-run")) process.exit(0);
if (process.env.GITHUB_REF !== "refs/heads/main" || revision !== GITHUB_SHA) {
  throw new Error("Expected the checked main revision");
}
if (!VERCEL_TOKEN) throw new Error("Set VERCEL_TOKEN in giftly-production");

async function api(path, body) {
  const response = await fetch(
    "https://api.vercel.com" + path + "?teamId=" + teamId,
    {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + VERCEL_TOKEN,
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    },
  );
  if (!response.ok)
    throw new Error("Vercel API " + path + " HTTP " + response.status);
  return response.json();
}

const { id } = await api("/v13/deployments", {
  name: "giftly-nu",
  project,
  target: "production",
  files,
  projectSettings: { framework: "nextjs", rootDirectory },
  meta: { giftlyCommit: revision },
});
if (!id?.startsWith("dpl_")) throw new Error("Missing deployment ID");
console.log("Vercel deployment:", id);
for (let i = 0; i < 80; i++) {
  await delay(8000);
  const deployment = await api("/v13/deployments/" + id);
  const state = deployment.readyState;
  console.log(state);
  if (["ERROR", "CANCELED"].includes(state))
    throw new Error("Vercel deployment " + state);
  if (state !== "READY" || !deployment.alias?.includes(domain)) continue;
  const page = await fetch("https://" + domain, {
    signal: AbortSignal.timeout(15000),
  });
  if (page.ok && (await page.text()).includes("Giftly")) {
    console.log("Published https://" + domain);
    process.exit(0);
  }
}
throw new Error("Production verification timed out");
