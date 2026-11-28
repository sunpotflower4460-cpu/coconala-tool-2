# RELEASE_PROCESS.md

正式販売化の優先度・タグ種別ごとの必須条件は [`docs/RELEASE_GATES.md`](RELEASE_GATES.md) を参照。

## バージョニング

- `package.json` / `src-tauri/Cargo.toml` / `src-tauri/tauri.conf.json`のバージョンを一致させる。
- [Semantic Versioning](https://semver.org/)に従う(`MAJOR.MINOR.PATCH`)。
- `pnpm check:release`(`scripts/verify-release.mjs`)で3箇所のバージョン一致と`CHANGELOG.md`への記載を機械的に確認できる(通常CIで実行)。
- `pnpm check:release -- --rc`(または`RELEASE_RC=1`)はRCタグ用。バージョン一致・秘密情報・販売OS表記・自動更新未実装の明記を必須にする。規約の`_DRAFT`やpublisher空は許容する。
- `pnpm check:release -- --strict`(または`RELEASE_STRICT=1`)を付けると、LICENSE・利用規約・免責事項のプレースホルダー、`bundle.publisher`/`bundle.copyright`の未設定、サポート窓口未確定、CHANGELOGの正式セクション欠如も検出してエラー終了する。正式タグ(`vX.Y.Z`、`-rc`を含まない)のリリースではこのstrictモードを通過させること。
- 人間確認項目は`docs/RELEASE_EVIDENCE.md`へ記録する。ワークフローはそれらを完了扱いにしない。

## リリース手順

1. `main`ブランチが緑(CI全通過)であることを確認する
2. バージョン番号を3箇所(`package.json` / `src-tauri/Cargo.toml` / `src-tauri/tauri.conf.json`)で更新し、`CHANGELOG.md`の`[Unreleased]`を`[X.Y.Z] - YYYY-MM-DD`へ変更して新しい`[Unreleased]`を追加する
3. `pnpm check:release`でバージョン整合性を確認する
4. `vX.Y.Z`タグを作成しプッシュする
5. `.github/workflows/release.yml`がゲートジョブのあとmacOS/Windows向けビルドを実行し、GitHub Releaseをdraftとして作成する。RCタグは prerelease=true。コード署名の秘密情報が`docs/MANUAL_STEPS.md`のPhase5項目に従ってGitHub Secretsへ登録されている前提。未登録の間は署名なしビルドになる。Windows成果物は初回販売対象外(`docs/SUPPORTED_PLATFORMS.md`)
6. 署名・公証が正しく行われたか実機で確認し、`docs/RELEASE_EVIDENCE.md`の人間確認欄へ記録する(`docs/MANUAL_STEPS.md`)
7. 自動更新(`tauri-plugin-updater`)を有効化している場合、`latest.json`が正しいバージョン・署名を指しているか確認する(ADR 0008、未導入の間はこの手順は不要)
8. ココナラ向けの有料配布物は、下記の手順で納品用ZIPを作る。GitHub Release の draft は販売者が確認する。

## Mac版のCI確認用DMG

CIの「Production build (macos-latest)」では、Apple SiliconとIntelの両方を含むDMGを作成する。DMGを開いてコピーしたアプリを起動し、SQLiteの初期化まで確認する。公証券のないDMGが納品用ZIPの作成時に拒否されることも確認する。

CIのArtifactsから `macOS-test-DMG-no-notarization` を14日間ダウンロードできる。社内の検証用に使い、販売前には配布に使うDMGの署名・公証・実Macでの起動を確認する。

## ココナラ納品用ZIP

ココナラ運営に、完成品の買い切り出品・DMGを含むZIPの納品・購入者への更新版提供の3点を確認する。回答が揃ったら許可された経路を出品ページとマニュアルへ反映する。[ファイル販売の対応形式](https://help.coconala.com/hc/ja/articles/46003153445401) · [トークルームの添付仕様](https://help.coconala.com/hc/ja/articles/218180658)

1. 配布するDMGをDeveloper IDで署名したアプリから作る。DMG自体の公証券が付いていない場合は、実Macで `xcrun notarytool submit --keychain-profile "<設定したプロファイル>" --wait "<配布するDMG>"` を実行し、結果が `Accepted` になったら `xcrun stapler staple "<配布するDMG>"` を実行する。 [Appleの公証手順](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow)
2. DMGと同じバージョンのチェックアウトから、実Macで次を実行する。

   ```sh
   pnpm package:coconala:mac "/path/to/installer.dmg" "/path/to/output-directory"
   ```

   公証券・Developer ID署名・Gatekeeper・バージョンを確認して、DMGと2つの説明書を同梱する。トークルームの上限を基準に、ZIPが200MBを超えた場合は処理が止まる。成功時に表示されたSHA-256をリリース証跡に残す。

3. 納品用ZIPを展開してインストールし、同梱の手順で初回起動できることを実機で確認する。有料版のインストーラーは確認済みの納品ルートで届ける。

## ロールバック方針

- 更新に失敗した場合、旧バージョンが起動できることを確認してから公開する。
- 重大な不具合が判明した場合、`latest.json`を1つ前の安定版へ戻し、新しいdraftで再修正版を準備する。
- 署名鍵・更新配信先が未整備の間(ADR 0008)は自動更新自体が無効なため、この方針は署名付き更新を有効化した後にのみ適用される。

## 未確定事項

- 自動更新(`tauri-plugin-updater`)の実際の組み込みは、署名鍵生成・配信先決定後に行う(`docs/MANUAL_STEPS.md`のPhase5項目、ADR 0008)。
