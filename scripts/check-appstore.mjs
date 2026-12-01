#!/usr/bin/env node
// 使い方: pnpm check:appstore            … 未記入の項目があれば失敗(提出前)
//         pnpm check:appstore --code-only … コードと同梱ファイルだけを判定(CI向け)
// 実機確認、App Store Connectの登録、契約はこのコマンドでは確認できない。
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectAppStoreFindings } from "./appstore-checks.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const codeOnly = process.argv.includes("--code-only");
const { errors, blockers } = collectAppStoreFindings(rootDir);

if (errors.length === 0) {
  console.log("OK  掲載文の文字数、商品ID、アイコン、スクリーンショット、プライバシー設定");
} else {
  console.error(`エラー(${errors.length}件)`);
  for (const line of errors) console.error(`  - ${line}`);
}
if (blockers.length > 0) {
  console.warn(`提出前に必要な未完了の項目(${blockers.length}件)`);
  for (const line of blockers) console.warn(`  - ${line}`);
}
console.log("注記: 手順は docs/APP_STORE_SUBMISSION.md を参照してください。");
process.exitCode = errors.length > 0 || (!codeOnly && blockers.length > 0) ? 1 : 0;
