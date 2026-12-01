#!/usr/bin/env node
// iPhone版のXcodeプロジェクト(src-tauri/gen/apple)を生成し、申請に必要な設定を足す。
// 生成物はgit管理外なので、作り直すときは毎回このスクリプトを使う。
//   - 対応端末をiPhoneのみにする
//   - PrivacyInfo.xcprivacy をアプリへ同梱する
//   - Xcodeの実行時に、ローカル購入テスト(Products.storekit)を使う
//   - 商品用のアプリアイコンを入れる
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { patchIosProjectSpec } from "./ios-project-spec.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appleDir = path.join(rootDir, "src-tauri", "gen", "apple");

function hasCommand(name) {
  try {
    execFileSync("/usr/bin/which", [name], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const env = { ...process.env };
// rustupのツールチェーンを優先する(Homebrew版のcargoはiOS向けターゲットを持たない)。
const cargoBin = path.join(homedir(), ".cargo", "bin");
if (existsSync(cargoBin)) env.PATH = `${cargoBin}:${env.PATH}`;

// 手元のMacでは、tauriがHomebrewで不足ツールを自動インストールしないようにする。
// idevicesyslog(実機ログ表示)とpod(このアプリはPodsを使わない)は、無くてもビルドできる。
let shimDir;
if (!env.CI) {
  const missing = ["idevicesyslog", "pod"].filter((name) => !hasCommand(name));
  if (missing.length > 0) {
    if (!hasCommand("xcodegen")) {
      throw new Error("xcodegen がありません。先にインストールしてください。");
    }
    shimDir = mkdtempSync(path.join(tmpdir(), "ios-setup-"));
    for (const name of [...missing, "brew"]) {
      const file = path.join(shimDir, name);
      writeFileSync(file, `#!/bin/sh\nexit ${name === "brew" ? 1 : 0}\n`);
      chmodSync(file, 0o755);
    }
    env.PATH = `${shimDir}:${env.PATH}`;
    console.log(`未インストールのため省略します: ${missing.join(", ")}`);
  }
}

const run = (command, args, cwd = rootDir) =>
  execFileSync(command, args, { cwd, env, stdio: "inherit" });

try {
  // 以前の生成物が残っていると、定義が更新されない。毎回作り直す。
  rmSync(appleDir, { recursive: true, force: true });
  run("pnpm", ["tauri", "ios", "init", "--ci", "--skip-targets-install"]);

  const specPath = path.join(appleDir, "project.yml");
  writeFileSync(specPath, patchIosProjectSpec(readFileSync(specPath, "utf8")));

  cpSync(
    path.join(rootDir, "src-tauri", "icons", "ios"),
    path.join(appleDir, "Assets.xcassets", "AppIcon.appiconset"),
    { recursive: true },
  );

  run("xcodegen", ["generate", "--spec", "project.yml"], appleDir);
  console.log("OK  iPhone版のXcodeプロジェクトを準備しました: src-tauri/gen/apple");
} finally {
  if (shimDir) rmSync(shimDir, { recursive: true, force: true });
}
