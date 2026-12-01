# iPhone版 App Store申請手順

対象はiPhone版(Bundle ID `com.mitsumoridesk.ios`、バージョン `1.0.0`、iOS 16以降、iPhone専用)です。
Mac版はApp Storeへ出さず、これまでどおりDMGで配布します。

要件は2026-12-01にAppleの公式ページで確認しました。申請の直前にもう一度確認してください。
[今後の要件](https://developer.apple.com/news/upcoming-requirements/)(2026-04-28以降はXcode 26とiOS 26 SDK以降が必須) ·
[スクリーンショットの寸法](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications)

## 1. リポジトリで用意済みのもの

| 項目                                                         | 場所                                              |
| ------------------------------------------------------------ | ------------------------------------------------- |
| 掲載文(名前・サブタイトル・説明・キーワード・プロモーション) | `store/appstore/metadata/ja/`                     |
| 審査メモ(英語)                                               | `store/appstore/review_notes.txt`                 |
| カテゴリ・SKU・アプリ内購入などの入力値                      | `store/appstore/app-store.json`                   |
| スクリーンショット                                           | `store/appstore/screenshots/ja/`                  |
| アプリアイコン(元データはSVG)                                | `src-tauri/icons/source/`、`src-tauri/icons/ios/` |
| プライバシーマニフェスト                                     | `src-tauri/ios/PrivacyInfo.xcprivacy`             |
| 暗号化の申告、日本語表示の設定                               | `src-tauri/Info.ios.plist`                        |
| ローカル購入テスト用の商品定義                               | `src-tauri/ios/Products.storekit`                 |
| アプリ内のプライバシーポリシー・サポート・ライセンス         | メニューの「アプリ情報・サポート」                |
| サポートページとプライバシーポリシーのHTML生成               | `pnpm appstore:site`                              |

`Products.storekit` の価格(1000円)はテスト用の仮の値です。実際の価格はApp Store Connectで決めます。

## 2. 提出前に決めて記入するもの

`src/config/store-info.json` を埋めます。アプリ内の表示と、生成するページに反映されます。

| キー                | 内容                                          |
| ------------------- | --------------------------------------------- |
| `sellerName`        | 販売者名(App Storeに表示される名義と合わせる) |
| `copyright`         | 例: `2026 氏名`                               |
| `supportEmail`      | 利用者からの連絡を受けるメールアドレス        |
| `supportUrl`        | 公開したサポートページの `https://` URL       |
| `privacyPolicyUrl`  | 公開したプライバシーポリシーの `https://` URL |
| `privacyPolicyDate` | 制定日                                        |

1. `sellerName`・`supportEmail`・`privacyPolicyDate` を記入して `pnpm appstore:site` を実行する。
2. `dist-appstore-site/` の2ページを、内容を確認したうえで公開する(GitHub Pagesなど)。
3. 公開したURLを `supportUrl`・`privacyPolicyUrl` に記入する。
4. `pnpm check:appstore` で、未完了の項目が残っていないことを確認する。

プライバシーポリシー(`src/config/privacy-policy.json`)はアプリの現在の動きに基づく下書きです。
公開前に本人が確認し、必要なら専門家の確認を受けてください。解析・広告・通信先を追加したら、
このポリシー、プライバシーマニフェスト、App Store Connectの申告、`ITSAppUsesNonExemptEncryption` を見直します。

## 3. App Store Connectでの作業

1. 有料アプリ契約に同意し、銀行口座と税務情報を登録する(アプリ内購入の販売に必須)。
2. 新規アプリを作成する: プラットフォーム iOS、名前 `見積・請求書デスク`(使用済みなら別名にして `name.txt` も更新)、
   言語 日本語、Bundle ID `com.mitsumoridesk.ios`、SKU `mitsumori-desk-ios`。
3. アプリ情報: サブタイトル、カテゴリ(ビジネス/仕事効率化)、プライバシーポリシーURL、コンテンツ配信権(第三者のコンテンツなし)。
4. 年齢制限の質問にすべて「なし」「いいえ」で回答する(想定 4+)。回答は実際の機能と照らして確認する。
5. アプリのプライバシー: 「データを収集しない」。
6. 価格: 無料。配信地域: 日本(EUへ配信する場合はDSAのトレーダー情報が必要)。
7. アプリ内購入を作成する: 非消耗型、参照名 `Full Version`、製品ID `com.mitsumoridesk.ios.full`、
   表示名 `買い切り版`、説明 `2件目以降の見積書と請求書・納品書・領収書を作成`、価格、審査用スクリーンショット。
8. バージョン 1.0.0: スクリーンショット、掲載文、サポートURL、著作権、審査の連絡先、審査メモ。サインインは不要。
9. 初回は、アプリ内購入をアプリのバージョンと一緒に審査へ提出する。

## 4. ビルドとアップロード

Xcodeに開発者アカウントでサインインしたMacで実行します。チームIDはリポジトリへ書き込みません。

```bash
APPLE_DEVELOPMENT_TEAM=<チームID> pnpm ios:release 1
```

`pnpm ios:release` は、未完了の項目があると停止します。ビルド番号はアップロードのたびに増やします。
初回は、XcodeがBundle IDと配布用の証明書・プロファイルをApple側に登録することがあります。
できたIPAを、XcodeのOrganizerまたはTransporterアプリでアップロードし、TestFlightで確認してから審査へ出します。

## 5. 開発中の確認コマンド

```bash
pnpm ios:setup          # Xcodeプロジェクトを作り直す(生成物はgit管理外)
pnpm ios:sim:build      # Intel Mac: Simulator向けビルド
pnpm check:appstore --code-only
pnpm licenses:generate  # 依存関係を更新したら実行してコミット
```

購入の流れは、`pnpm tauri ios dev --open` でXcodeを開き、Xcodeの実行ボタンから起動すると
`Products.storekit` を使って課金なしで確認できます。

## 6. Simulatorで確認済みのこと(2026-12-01)

iPhone 17 Pro(iOS 26.2)のSimulatorで、次を操作して確認しました。

- 起動とデータベースの初期化、初回設定、お客様の登録、見積書の下書きと発行
- PDFの生成(A4・1ページ)と共有画面の表示
- 無料枠の後の請求書への変換が購入画面へ進むこと
- ローカル購入テスト(Xcodeのテスト環境、価格は仮の1000円): 価格の表示、購入履歴がない場合の復元、
  購入、購入後に請求書の下書きを作れること
- アプリ情報・サポートと、オープンソースライセンスの表示

実機向け(arm64)の署名なしアーカイブも作成し、Info.plist・プライバシーマニフェスト・参照しているシステム関数を確認しました。

未確認: 署名付きのビルド、アップロード、実機、TestFlight、実際のApp Storeでの購入、購入キャンセルと保留、複数ページのPDF、
共有先アプリへの送付、iPadの互換表示、iOS 16〜18。

`store/appstore/review/iap-draft.png` は仮の価格で撮ったものです。価格を決めたら実際の価格が表示された画面を撮り直し、
`store/appstore/review/iap.png` として保存します。

## 7. 今後の注意

- 起動時に「`UIScene` lifecycle will soon be required」という警告が出ます。現在のiOS 26 SDKでのビルドは動きますが、
  新しいSDKへ上げる前に、TauriがUISceneに対応した版へ更新して起動を確認してください。
- キーボードを開いて入力欄へ移動したとき、上部の見出しが一時的にステータスバーと重なる表示を確認しました。実機で確認してください。
- ライセンス表示のうち、本文ファイルが配布物に含まれないパッケージは、一覧の名前・ライセンス名・配布元だけを掲載しています
  (`pnpm licenses:generate` の出力で件数を確認できます)。
- プライバシーマニフェストのディスク容量API(`E174.1`)は、SQLiteが保存先を調べるために使う `statfs` への申告です。
  Appleの理由コードの中で最も近いものを選んでいます。

## 8. 実機で確認すること(提出前)

[iPhone版の検証手順](IPHONE_RELEASE.md) の項目を実機とTestFlightで確認し、結果を記録します。
Simulatorでの確認は、実機の確認の代わりにはなりません。
