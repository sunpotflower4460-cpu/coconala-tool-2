#!/usr/bin/env node
// App Store Connectに登録する「サポートURL」「プライバシーポリシーURL」用のページを
// dist-appstore-site/ へ生成する。公開(アップロード)はしない。
//   pnpm appstore:site          … src/config/store-info.json が必要
//   pnpm appstore:site --draft  … 未記入でも、下書きと分かる形で生成する
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (relative) => JSON.parse(readFileSync(path.join(rootDir, relative), "utf8"));
const info = readJson("src/config/store-info.json");
const policy = readJson("src/config/privacy-policy.json");
const draft = process.argv.includes("--draft");

const missing = ["sellerName", "supportEmail", "privacyPolicyDate"].filter((key) => !info[key]);
if (missing.length > 0 && !draft) {
  console.error(`src/config/store-info.json の ${missing.join("、")} を記入してください。`);
  process.exit(1);
}

const escape = (value) =>
  String(value).replace(
    /[&<>"]/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char],
  );
const paragraphs = (items) => items.map((item) => `<p>${escape(item)}</p>`).join("\n");

const page = (title, body) => `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} - 見積・請求書デスク</title>
<style>
body { margin: 0 auto; max-width: 42rem; padding: 1.5rem 1rem 3rem; line-height: 1.8;
  font-family: -apple-system, "Hiragino Sans", sans-serif; color: #172b29; background: #fff; }
a { color: #126550; }
.draft { padding: .5rem 1rem; border: 2px solid #a52927; color: #a52927; }
</style>
</head>
<body>
${missing.length > 0 ? '<p class="draft">下書き(未記入の項目があります。公開しないでください)</p>' : ""}
${body}
</body>
</html>
`;

const contact = info.supportEmail
  ? `<p>メール: <a href="mailto:${escape(info.supportEmail)}">${escape(info.supportEmail)}</a></p>`
  : "<p>(メールアドレス未記入)</p>";
const seller = escape(info.sellerName || "(販売者名未記入)");

const support = page(
  "サポート",
  `<h1>見積・請求書デスク サポート</h1>
<p>iPhone版の使い方や不具合は、次の窓口へご連絡ください。機種、iOSのバージョン、アプリのバージョンを添えてください。</p>
${contact}
<p>提供者: ${seller}</p>
<h2>よくある質問</h2>
<h3>購入した利用権が反映されない</h3>
<p>通信できる状態で、メニューの「買い切り・購入の復元」から「購入を復元する」を押してください。</p>
<h3>機種変更で帳票は移せますか</h3>
<p>購入の復元で戻るのは利用権です。帳票はPDFにして保管してください。端末のバックアップからの復元は、Appleの手順に従います。</p>
<h3>返金について</h3>
<p>アプリ内購入の支払いと返金はAppleが扱います。Appleの案内に沿って申請してください。</p>
<p><a href="privacy.html">プライバシーポリシー</a></p>`,
);

const privacy = page(
  policy.title,
  `<h1>${escape(policy.title)}</h1>
<p>${escape(policy.intro)}</p>
${policy.sections.map((s) => `<h2>${escape(s.heading)}</h2>\n${paragraphs(s.body)}`).join("\n")}
<h2>連絡先</h2>
<p>提供者: ${seller}</p>
${contact}
<p>制定日: ${escape(info.privacyPolicyDate || "(未記入)")}</p>
<p><a href="index.html">サポート</a></p>`,
);

const outputDir = path.join(rootDir, "dist-appstore-site");
mkdirSync(outputDir, { recursive: true });
writeFileSync(path.join(outputDir, "index.html"), support);
writeFileSync(path.join(outputDir, "privacy.html"), privacy);
console.log(`OK  dist-appstore-site/ に生成しました${missing.length > 0 ? "(下書き)" : ""}`);
