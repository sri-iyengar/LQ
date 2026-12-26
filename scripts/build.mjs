import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const publicDir = fileURLToPath(new URL("../public/", import.meta.url));
const output = fileURLToPath(new URL("../dist/Life_Quest.html", import.meta.url));
let html = await readFile(path.join(publicDir, "index.html"), "utf8");

async function inline(pattern, render) {
  for (const match of [...html.matchAll(pattern)]) {
    const resolved = path.resolve(publicDir, match[1]);
    if (!resolved.startsWith(publicDir)) throw new Error("Outside public directory: " + match[1]);
    const source = await readFile(resolved, "utf8");
    html = html.replace(match[0], () => render(source)); // preserve literal $ in the source
  }
}
await inline(/<link rel="stylesheet" href="([^"]+)"\s*\/?>/g, (css) => {
  if (/<\/style/i.test(css)) throw new Error("Stylesheet contains an embedded closing style tag");
  return "<style>" + css + "</style>";
});
await inline(/<script src="([^"]+)"><\/script>/g, (js) => {
  if (/<\/script/i.test(js)) throw new Error("Script contains an embedded closing script tag");
  return "<script>" + js + "</script>";
});
if (/<script\b[^>]*\bsrc=|<link\b[^>]*\brel="stylesheet"/i.test(html))
  throw new Error("An external asset was not bundled.");
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, html, "utf8");
console.log("Built dist/Life_Quest.html — open it directly, no server required.");
