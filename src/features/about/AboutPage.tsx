import { getVersion } from "@tauri-apps/api/app";
import { ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeading } from "@/components/layout/PageHeading";
import storeInfo from "@/config/store-info.json";
import { SupportContact } from "@/features/about/SupportContact";

export function AboutPage() {
  const [version, setVersion] = useState("確認中…");

  useEffect(() => {
    let active = true;
    getVersion().then(
      (value) => active && setVersion(value),
      () => active && setVersion("取得できませんでした"),
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="page">
      <PageHeading title="アプリ情報・サポート" />

      <section className="surface panel about-text">
        <h2>お問い合わせ</h2>
        <SupportContact email={storeInfo.supportEmail} url={storeInfo.supportUrl} />
        <p className="muted">
          お問い合わせの際は、お使いのiPhoneの機種、iOSのバージョン、このアプリのバージョンをお知らせください。
        </p>
        <p>バージョン: {version}</p>
      </section>

      <section className="surface panel about-text">
        <h2>使い方</h2>
        <p>
          会社情報と宛先を登録して見積書を作り、「発行する」を押すと内容が固定されます。直すときは、複製して新しい下書きを作ります。
        </p>
        <p>
          発行した帳票は「PDFを確認・共有」から、ファイルへの保存やメールでの送付ができます。見積書1件の発行とPDF共有までは無料です。
        </p>
      </section>

      <section className="surface panel about-text">
        <h2>データの保存</h2>
        <p>
          データはこのiPhone内に保存します。アプリを削除するとデータも消えます。大事な帳票はPDFにして保管してください。
        </p>
        <p>購入の復元で戻るのは買い切り版の利用権です。帳票データは、購入の復元では戻りません。</p>
      </section>

      <section className="surface panel about-text">
        <h2>ご利用上の注意</h2>
        <p>
          金額、消費税額、宛先は、発行前に必ずご自身で確認してください。本アプリは、税務や法務の判断を行いません。
        </p>
      </section>

      <nav className="surface panel about-links" aria-label="規約と情報">
        <Link to="/privacy">
          プライバシーポリシー
          <ChevronRight aria-hidden="true" />
        </Link>
        <Link to="/purchase">
          買い切り・購入の復元
          <ChevronRight aria-hidden="true" />
        </Link>
        <Link to="/licenses">
          オープンソースライセンス
          <ChevronRight aria-hidden="true" />
        </Link>
      </nav>
    </div>
  );
}
