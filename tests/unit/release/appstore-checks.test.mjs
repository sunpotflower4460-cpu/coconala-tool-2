// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkLength,
  checkStoreInfo,
  collectAppStoreFindings,
} from "../../../scripts/appstore-checks.mjs";
import { patchIosProjectSpec, simulatorProjectSpec } from "../../../scripts/ios-project-spec.mjs";

const rootDir = path.resolve(__dirname, "../../..");

// tauri-cli 2.11 が生成する project.yml のうち、差し込みに使う部分。
const SPEC = `name: mitsumori-desk
options:
  bundleIdPrefix: com.mitsumoridesk.ios
targetTemplates:
  app:
    scheme:
      environmentVariables:
        RUST_LOG: info
targets:
  mitsumori-desk_iOS:
    sources:
      - path: Externals
      - path: LaunchScreen.storyboard
    scheme:
      environmentVariables:
        RUST_LOG: info
    settings:
      base:
        ENABLE_BITCODE: false
    preBuildScripts:
      - script: pnpm tauri ios xcode-script
`;

describe("App Store申請の検査", () => {
  it("リポジトリ内の掲載文・アイコン・商品IDに不備がない", () => {
    expect(collectAppStoreFindings(rootDir).errors).toEqual([]);
  });

  it("キーワードはバイト数で上限を判定する", () => {
    expect(checkLength("keywords", "a".repeat(100), { maxBytes: 100 })).toEqual([]);
    expect(checkLength("keywords", "あ".repeat(34), { maxBytes: 100 })).toHaveLength(1);
  });

  it("販売者情報の未記入とhttps以外のURLを未完了として挙げる", () => {
    expect(checkStoreInfo({})).toHaveLength(6);
    const filled = {
      sellerName: "見本",
      copyright: "2026 見本",
      supportEmail: "support@example.com",
      supportUrl: "http://example.com",
      privacyPolicyUrl: "https://example.com/privacy.html",
      privacyPolicyDate: "2026-01-01",
    };
    expect(checkStoreInfo(filled)).toEqual([expect.stringContaining("supportUrl")]);
  });

  it("プライバシーマニフェストは追跡もデータ収集もしないと宣言する", () => {
    const manifest = readFileSync(
      path.join(rootDir, "src-tauri/ios/PrivacyInfo.xcprivacy"),
      "utf8",
    );
    expect(manifest).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);
    expect(manifest).toMatch(/<key>NSPrivacyCollectedDataTypes<\/key>\s*<array\/>/);
  });
});

describe("iPhone版のXcode設定", () => {
  it("iPhone専用化・プライバシー情報・購入テストを差し込み、二重には適用しない", () => {
    const patched = patchIosProjectSpec(SPEC);
    expect(patched).toContain('TARGETED_DEVICE_FAMILY: "1"');
    expect(patched).toContain("../../ios/PrivacyInfo.xcprivacy");
    expect(patched).toContain("- path: Externals\n        buildPhase: none\n");
    expect(patched.match(/storeKitConfiguration/g)).toHaveLength(1);
    expect(patched.indexOf("storeKitConfiguration")).toBeGreaterThan(patched.indexOf("targets:\n"));
    expect(patchIosProjectSpec(patched)).toBe(patched);
  });

  it("差し込み先がなければ失敗する", () => {
    expect(() => patchIosProjectSpec("name: x\n")).toThrow(/差し込み先/);
  });

  it("Simulator用の定義はRustのビルド手順を含まない", () => {
    const spec = simulatorProjectSpec(SPEC);
    expect(spec).toContain("name: mitsumori-sim");
    expect(spec).not.toContain("preBuildScripts");
  });
});
