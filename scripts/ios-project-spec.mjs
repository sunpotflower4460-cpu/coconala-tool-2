// tauriが生成するXcodeGenの定義(project.yml)へ、申請用の設定を足す。
// 生成内容が変わって差し込み先が見つからない場合は、黙って進めず失敗させる。

function insertAfter(text, anchor, addition, from = 0) {
  const index = text.indexOf(anchor, from);
  if (index < 0) {
    throw new Error(`project.yml に差し込み先がありません: ${JSON.stringify(anchor)}`);
  }
  const end = index + anchor.length;
  return text.slice(0, end) + addition + text.slice(end);
}

export function patchIosProjectSpec(spec) {
  if (spec.includes("PrivacyInfo.xcprivacy")) return spec;

  let text = insertAfter(spec, "options:\n", "  developmentLanguage: ja\n");
  // 静的ライブラリはリンクだけに使う。リソースとして.appへ入ると提出できない。
  // (生成し直すときにExternalsにlibapp.aが残っていると、そのまま同梱されてしまう)
  text = insertAfter(text, "      - path: Externals\n", "        buildPhase: none\n");
  text = insertAfter(
    text,
    "      - path: LaunchScreen.storyboard\n",
    "      - path: ../../ios/PrivacyInfo.xcprivacy\n        buildPhase: resources\n",
  );
  const targets = text.indexOf("\ntargets:\n");
  if (targets < 0) throw new Error("project.yml に targets がありません");
  text = insertAfter(
    text,
    "\n    scheme:\n",
    "      storeKitConfiguration: ../../ios/Products.storekit\n",
    targets,
  );
  return insertAfter(text, "\n      base:\n", '        TARGETED_DEVICE_FAMILY: "1"\n', targets);
}

/** Intel MacのSimulator用: Rustをビルドする手順を除いた定義を作る。 */
export function simulatorProjectSpec(spec) {
  const start = spec.indexOf("\n    preBuildScripts:\n");
  if (start < 0) throw new Error("project.yml に preBuildScripts がありません");
  return `${spec.slice(0, start).replace(/^name: .*$/m, "name: mitsumori-sim")}\n`;
}
