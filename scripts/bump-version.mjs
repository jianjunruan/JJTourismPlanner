#!/usr/bin/env node
// 把网站版本号提升一步，并刷新页面里的缓存链接（?v=…），让手机和浏览器加载新的文件。
//
//   node scripts/bump-version.mjs           1.2.0 → 1.2.1 … 1.2.9 → 1.3.0 … 1.9.9 → 2.0.0
//   node scripts/bump-version.mjs --check   只显示「当前 → 下一个」版本，不改文件
//
// 改动：
//   - site/js/config.js 里的 version: "X.Y.Z"（显示在每页底部「JJ 旅游计划 vX.Y.Z」）
//   - site/ 下每个 .html 里本地 .js / .css / 图标链接的 ?v=X.Y.Z
// 每个改动（一个 PR）运行一次，在提交之前。
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "site");
const configPath = join(site, "js/config.js");
const config = readFileSync(configPath, "utf8");
const m = config.match(/version:\s*"(\d+)\.(\d+)\.(\d+)"/);
if (!m) {
  console.error('site/js/config.js 里找不到 version: "X.Y.Z"');
  process.exit(1);
}
let [major, minor, patch] = m.slice(1).map(Number);
const current = `${major}.${minor}.${patch}`;
// 后两位各自 0–9，满 9 进位
patch++;
if (patch > 9) {
  patch = 0;
  minor++;
  if (minor > 9) {
    minor = 0;
    major++;
  }
}
const next = `${major}.${minor}.${patch}`;

if (process.argv.includes("--check")) {
  console.log(`current ${current} → next ${next}`);
  process.exit(0);
}

writeFileSync(configPath, config.replace(m[0], `version: "${next}"`));

// 本地的脚本、样式和图标（不含 http(s):// 或 // 开头的外部链接），有没有旧的 ?v= 都可以
const LINK = /((?:src|href)=")((?!https?:|\/\/|data:)[^"?#]+\.(?:js|css|svg|png))(?:\?[^"#]*)?(")/g;
const pages = readdirSync(site).filter((f) => f.endsWith(".html")).map((f) => join(site, f));
let links = 0;
for (const page of pages) {
  const html = readFileSync(page, "utf8");
  const out = html.replace(LINK, (_, a, path, z) => {
    links++;
    return `${a}${path}?v=${next}${z}`;
  });
  if (out !== html) writeFileSync(page, out);
}
console.log(`version ${current} → ${next} (${links} links in ${pages.length} pages)`);
