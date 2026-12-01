#!/usr/bin/env node
// アプリに同梱するオープンソースのライセンス表示を public/third-party-licenses.txt へ生成する。
// 依存関係を追加・更新したら `pnpm licenses:generate` を実行してコミットする。
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = path.join(rootDir, "public", "third-party-licenses.txt");
const targets = ["aarch64-apple-ios", "aarch64-apple-darwin", "x86_64-apple-darwin"];
const licenseFilePattern = /^(licen[sc]e|copying|notice|unlicense)([-._].*)?$/i;

const run = (command, args) =>
  execFileSync(command, args, { cwd: rootDir, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

function licenseTexts(directory) {
  if (!directory || !existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => licenseFilePattern.test(name))
    .sort()
    .map((name) => path.join(directory, name))
    .filter((file) => statSync(file).isFile())
    .map((file) => readFileSync(file, "utf8").replace(/\r\n/g, "\n").trim());
}

function rustPackages() {
  const found = new Map();
  for (const target of targets) {
    const metadata = JSON.parse(
      run("cargo", [
        "metadata",
        "--format-version",
        "1",
        "--locked",
        "--filter-platform",
        target,
        "--manifest-path",
        "src-tauri/Cargo.toml",
      ]),
    );
    const packages = new Map(metadata.packages.map((item) => [item.id, item]));
    const nodes = new Map(metadata.resolve.nodes.map((node) => [node.id, node]));
    const queue = [metadata.resolve.root];
    const visited = new Set();
    while (queue.length > 0) {
      const id = queue.pop();
      if (visited.has(id)) continue;
      visited.add(id);
      for (const dependency of nodes.get(id)?.deps ?? []) {
        // 開発時・ビルド時だけの依存は配布物に含まれない。
        if (dependency.dep_kinds.some((kind) => kind.kind === null)) queue.push(dependency.pkg);
      }
      const item = packages.get(id);
      // source が無いのは、このリポジトリ内のクレート。
      if (!item?.source) continue;
      found.set(`${item.name} ${item.version}`, {
        name: `${item.name} ${item.version}`,
        license: item.license ?? "ライセンスファイルを参照",
        url: item.repository ?? "",
        texts: licenseTexts(path.dirname(item.manifest_path)),
      });
    }
  }
  return [...found.values()];
}

function javascriptPackages() {
  const byLicense = JSON.parse(run("pnpm", ["licenses", "list", "--prod", "--json"]));
  return Object.entries(byLicense).flatMap(([license, items]) =>
    items.flatMap((item) =>
      item.versions.map((version, index) => ({
        name: `${item.name} ${version}`,
        license,
        url: item.homepage ?? "",
        texts: licenseTexts(item.paths?.[index]),
      })),
    ),
  );
}

const all = [...javascriptPackages(), ...rustPackages()].sort((a, b) =>
  a.name.localeCompare(b.name, "en"),
);

// 同じ本文は一度だけ載せ、使っているパッケージを並べる。
const grouped = new Map();
for (const item of all) {
  for (const text of item.texts) {
    if (!grouped.has(text)) grouped.set(text, []);
    grouped.get(text).push(item.name);
  }
}

const lines = [
  "このアプリは、次のオープンソースソフトウェアを利用しています。",
  "",
  "■ 一覧(名前 バージョン / ライセンス / 配布元)",
  ...all.map((item) => `- ${item.name} / ${item.license}${item.url ? ` / ${item.url}` : ""}`),
  "",
  "■ ライセンス本文",
];
for (const [text, names] of grouped) {
  lines.push("", "-".repeat(40), `対象: ${names.join(", ")}`, "", text);
}
writeFileSync(outputPath, `${lines.join("\n")}\n`);

const withoutText = all.filter((item) => item.texts.length === 0);
console.log(
  `${all.length}件を書き出しました: ${path.relative(rootDir, outputPath)} ` +
    `(${(statSync(outputPath).size / 1024).toFixed(0)} KB)`,
);
if (withoutText.length > 0) {
  console.log(`本文ファイルが同梱されていないもの(${withoutText.length}件。一覧にのみ掲載):`);
  for (const item of withoutText) console.log(`  - ${item.name} (${item.license})`);
}
