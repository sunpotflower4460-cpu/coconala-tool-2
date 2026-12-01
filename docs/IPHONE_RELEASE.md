# iPhone版の実機検証と公開

申請の手順と入力値は [App Store申請手順](APP_STORE_SUBMISSION.md) を参照する。対応端末はiPhoneのみ。

iPhone版では、会社、顧客、価格表、帳票を端末内に保存する。見積書を1件発行してPDFを共有できるところまで無料とする。買い切り購入で2件目以降の見積と請求書・納品書・領収書を解放する。購入と復元はApple Accountで扱う。Mac版とiPhone版の帳票はPDFでやり取りできる。

## CIでの起動確認

CIの「iOS Simulator build and startup」では、ビルドしたアプリを新規iPhone Simulatorへインストールし、起動後のSQLite初期化を確認する。GitHub ActionsのArtifactsから起動画面 `iPhone-Simulator-startup` を14日間ダウンロードできる。

## 実機での起動

暫定の対象はiOS 16以降。MacにXcode、Node、pnpm、Rustをセットアップし、開発チームでテスト端末のプロビジョニングを行う。申請時はAppleが指定するXcode・iOS SDKを使用する。

```sh
pnpm install --frozen-lockfile
pnpm ios:setup
pnpm tauri ios dev --open
```

初期化で生成されるXcodeプロジェクトは `src-tauri/gen/apple` にある。Xcodeで開発チームと接続したiPhoneを選ぶ。アーカイブを作る際は `APPLE_DEVELOPMENT_TEAM` を設定し、`pnpm tauri ios build --export-method app-store-connect --build-number <増分番号>` を実行する。App Store Connectでビルドを選んでからTestFlightへ配信する。 [TauriのApp Store配信手順](https://v2.tauri.app/distribute/app-store/) · [Appleの提出要件](https://developer.apple.com/news/upcoming-requirements/)

## TestFlightと購入設定

1. App Store ConnectにBundle ID `com.mitsumoridesk.ios`、日本ストア向け無料アプリを登録する。有料アプリ契約、税務・銀行情報を設定する。
2. 非消耗型のアプリ内購入 `com.mitsumoridesk.ios.full` を登録し、「買い切り版」の説明と価格を設定する。購入画面にはApp Storeが返す価格が表示される。 [Appleの購入設定](https://developer.apple.com/help/app-store-connect/configure-in-app-purchase-settings/overview-for-configuring-in-app-purchases/)
3. 実機で次の項目を検証し、ビルド番号・端末・iOS・結果を記録する。

   - 会社情報から見積の下書き、プレビュー、無料の1件目の発行、PDF共有まで進む。PDFを「ファイルに保存」して開き、再起動後も同じ帳票を再共有できる。
   - 単ページ・複数ページ、日本語・長い備考・複数税率・値引きで、文字欠けや明細の欠落がない。MacへPDFを送り、同じ入力で金額が一致する。
   - 2件目の発行と帳票変換で購入画面へ進む。購入成功後に2件目を発行し、4種類の帳票を作成する。購入キャンセル・保留・復元も確認する。
   - 通信なしでの帳票作成、TestFlight更新後のデータ保持、異なるiOSバージョンでの挙動を確認する。購入の復元は利用権を対象とするため、端末間で帳票データを移す操作はPDF共有になる。

4. アプリアイコンとプライバシーマニフェストは同梱済み。依存関係を変えたら見直す。プライバシーポリシーとサポート窓口のURL、プライバシー申告、年齢制限、スクリーンショット、審査手順を登録する。初回のアプリとアプリ内購入を同時に申請する。 [App Store Connectのプライバシー申告](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/) · [初回購入商品の提出](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase/)
