// App Store申請の前に、リポジトリ内で確認できる項目を検査する。
// errors  : コードや同梱ファイルの不備(直さないと提出できない)
// blockers: 人が決める・用意する必要がある未完了の項目
// 文字数などの上限はApp Store Connectのヘルプ(2026-12-01確認)による。
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

// iPhoneのスクリーンショット寸法(縦向き)。medium(Dynamic Island 中サイズ)は必須。
export const SCREENSHOT_SIZES = {
  "iphone-medium": ["1179x2556", "1206x2622"],
  "iphone-large": ["1260x2736", "1290x2796", "1320x2868"],
};
const REQUIRED_SCREENSHOT_SET = "iphone-medium";
const FORBIDDEN_IN_METADATA = ["Android", "Windows", "ココナラ", "coconala", "Google Play"];

export function readPngInfo(file) {
  const data = readFileSync(file);
  if (data.length < 26 || data.toString("ascii", 12, 16) !== "IHDR") {
    throw new Error(`PNGではありません: ${file}`);
  }
  const colorType = data[25];
  return {
    width: data.readUInt32BE(16),
    height: data.readUInt32BE(20),
    // 4・6はアルファ付き。tRNSチャンクがあれば、パレット等でも透過になる。
    hasAlpha: colorType === 4 || colorType === 6 || data.includes("tRNS"),
  };
}

export function checkLength(label, value, { min = 1, maxChars, maxBytes }) {
  const text = value.trim();
  const chars = [...text].length;
  const bytes = Buffer.byteLength(text, "utf8");
  if (chars < min) return [`${label}: ${min}文字以上が必要です`];
  if (maxChars && chars > maxChars) return [`${label}: ${chars}文字(上限${maxChars}文字)`];
  if (maxBytes && bytes > maxBytes) return [`${label}: ${bytes}バイト(上限${maxBytes}バイト)`];
  return [];
}

export function checkStoreInfo(info) {
  const blockers = [];
  const required = {
    sellerName: "販売者名",
    copyright: "著作権表示(例: 2026 氏名)",
    supportEmail: "サポート用メールアドレス",
    supportUrl: "サポートページのURL",
    privacyPolicyUrl: "プライバシーポリシーのURL",
    privacyPolicyDate: "プライバシーポリシーの制定日",
  };
  for (const [key, label] of Object.entries(required)) {
    if (!String(info[key] ?? "").trim()) {
      blockers.push(`src/config/store-info.json の ${key}(${label})が未記入です`);
    }
  }
  for (const key of ["supportUrl", "privacyPolicyUrl"]) {
    const value = String(info[key] ?? "").trim();
    if (value && !/^https:\/\/[^\s]+\.[^\s]+$/.test(value)) {
      blockers.push(`src/config/store-info.json の ${key} は https:// で始まるURLにしてください`);
    }
  }
  return blockers;
}

export function collectAppStoreFindings(rootDir) {
  const errors = [];
  const blockers = [];
  const file = (relative) => path.join(rootDir, relative);
  const read = (relative) => {
    if (!existsSync(file(relative))) {
      errors.push(`ファイルがありません: ${relative}`);
      return null;
    }
    return readFileSync(file(relative), "utf8");
  };
  const readJson = (relative) => JSON.parse(read(relative) ?? "{}");

  const limits = {
    name: { min: 2, maxChars: 30 },
    subtitle: { maxChars: 30 },
    promotional_text: { maxChars: 170 },
    description: { maxChars: 4000 },
    keywords: { maxBytes: 100 },
  };
  for (const [name, limit] of Object.entries(limits)) {
    const value = read(`store/appstore/metadata/ja/${name}.txt`);
    if (value === null) continue;
    errors.push(...checkLength(name, value, limit));
    for (const word of FORBIDDEN_IN_METADATA) {
      if (value.toLowerCase().includes(word.toLowerCase())) {
        errors.push(`${name}: App Storeの掲載文に「${word}」を含めないでください`);
      }
    }
  }
  const notes = read("store/appstore/review_notes.txt");
  if (notes !== null) errors.push(...checkLength("review_notes", notes, { maxBytes: 4000 }));

  const store = readJson("store/appstore/app-store.json");
  const ios = readJson("src-tauri/tauri.ios.conf.json");
  if (store.bundleId !== ios.identifier) {
    errors.push("Bundle IDが app-store.json と tauri.ios.conf.json で一致しません");
  }
  if (!ios.version) errors.push("tauri.ios.conf.json に version がありません");

  const swift = read("src-tauri/ios-bridge/ios/Sources/MitsumoriIos.swift") ?? "";
  const storekit = readJson("src-tauri/ios/Products.storekit");
  for (const product of store.inAppPurchases ?? []) {
    errors.push(
      ...checkLength("IAP referenceName", product.referenceName, { maxChars: 64 }),
      ...checkLength("IAP displayName", product.displayName, { min: 2, maxChars: 30 }),
      ...checkLength("IAP description", product.description, { maxChars: 45 }),
    );
    if (!swift.includes(`"${product.productId}"`)) {
      errors.push(`Swiftのコードに商品ID ${product.productId} がありません`);
    }
    if (!(storekit.products ?? []).some((item) => item.productID === product.productId)) {
      errors.push(`Products.storekit に商品ID ${product.productId} がありません`);
    }
  }
  if ((store.inAppPurchases ?? []).length === 0) errors.push("アプリ内購入の定義がありません");

  const plist = read("src-tauri/Info.ios.plist") ?? "";
  if (!/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/.test(plist)) {
    errors.push("Info.ios.plist に ITSAppUsesNonExemptEncryption がありません");
  }
  read("src-tauri/ios/PrivacyInfo.xcprivacy");
  read("public/third-party-licenses.txt");

  const iconDirectory = "src-tauri/icons/ios";
  const icons = existsSync(file(iconDirectory))
    ? readdirSync(file(iconDirectory)).filter((name) => name.endsWith(".png"))
    : [];
  const iconInfos = icons.map((name) => ({
    name,
    ...readPngInfo(file(`${iconDirectory}/${name}`)),
  }));
  if (!iconInfos.some((info) => info.width === 1024 && info.height === 1024)) {
    errors.push(`${iconDirectory}: App Store用の1024×1024アイコンがありません`);
  }
  for (const info of iconInfos.filter((item) => item.hasAlpha)) {
    errors.push(`${iconDirectory}/${info.name}: アイコンは透過なしにしてください`);
  }

  for (const [set, sizes] of Object.entries(SCREENSHOT_SIZES)) {
    const directory = `store/appstore/screenshots/ja/${set}`;
    const shots = existsSync(file(directory))
      ? readdirSync(file(directory)).filter((name) => name.endsWith(".png"))
      : [];
    if (set === REQUIRED_SCREENSHOT_SET && shots.length === 0) {
      errors.push(`必須のスクリーンショットがありません: ${directory}`);
    }
    if (shots.length > 10) errors.push(`${directory}: スクリーンショットは10枚までです`);
    for (const name of shots) {
      const info = readPngInfo(file(`${directory}/${name}`));
      const size = `${info.width}x${info.height}`;
      if (!sizes.includes(size)) errors.push(`${directory}/${name}: 寸法 ${size} は使えません`);
      if (info.hasAlpha) errors.push(`${directory}/${name}: 透過(アルファ)を除いてください`);
    }
  }

  blockers.push(...checkStoreInfo(readJson("src/config/store-info.json")));
  if (!existsSync(file("store/appstore/review/iap.png"))) {
    blockers.push(
      "アプリ内購入の審査用スクリーンショット(store/appstore/review/iap.png)がありません",
    );
  }
  return { errors, blockers };
}
