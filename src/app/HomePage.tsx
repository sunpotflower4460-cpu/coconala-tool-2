import {
  ArrowRight,
  FilePlus2,
  FileText,
  Package,
  Receipt,
  ScanText,
  CreditCard,
  Upload,
  UserPlus,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getAppSettings } from "@/application/queries/get-app-settings.query";
import { listDocuments, type DocumentSummary } from "@/application/queries/list-documents.query";
import { DocumentTable } from "@/components/documents/DocumentTable";
import { ErrorBanner } from "@/components/feedback/ErrorBanner";
import { PageHeading } from "@/components/layout/PageHeading";
import { isIos } from "@/infrastructure/ios/ios";
import { useDatabase } from "@/infrastructure/database/use-database";

const DOCUMENT_CARDS = [
  { type: "estimate", to: "/estimates", label: "見積書", icon: FileText, color: "mint" },
  { type: "invoice", to: "/invoices", label: "請求書", icon: Receipt, color: "blue" },
  { type: "delivery_note", to: "/deliveries", label: "納品書", icon: Package, color: "amber" },
  { type: "receipt", to: "/receipts", label: "領収書", icon: CreditCard, color: "violet" },
] as const;

export function HomePage() {
  const db = useDatabase();
  const navigate = useNavigate();
  const [data, setData] = useState<{
    onboardingCompleted: boolean;
    documents: DocumentSummary[];
  }>();
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([getAppSettings(db), listDocuments(db)]).then(
      ([settings, documents]) => {
        if (active) setData({ onboardingCompleted: settings.onboardingCompleted, documents });
      },
      () => {
        if (active) setLoadError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [db]);

  const documents = data?.documents ?? [];
  const counts = { estimate: 0, invoice: 0, delivery_note: 0, receipt: 0 };
  for (const document of documents) counts[document.documentType]++;

  return (
    <div className="page home-page">
      <PageHeading title="ホーム" />
      {loadError && <ErrorBanner message="ホームのデータを読み込めませんでした。" />}
      {!data && !loadError && (
        <p className="muted" role="status">
          読み込み中…
        </p>
      )}
      {data && (
        <>
          <section className="home-hero">
            <div className="home-hero-content">
              <h2>{data.onboardingCompleted ? "見積書を作成する" : "初回設定"}</h2>
              <p>
                {data.onboardingCompleted
                  ? "顧客と明細を入力して、下書きから発行まで進められます。"
                  : "会社名や消費税の端数処理を設定すると、見積書の作成を始められます。"}
              </p>
              <button
                className="button button-hero"
                type="button"
                onClick={() =>
                  void navigate(data.onboardingCompleted ? "/estimates/new" : "/onboarding")
                }
              >
                {data.onboardingCompleted ? (
                  <FilePlus2 aria-hidden="true" />
                ) : (
                  <ArrowRight aria-hidden="true" />
                )}
                {data.onboardingCompleted ? "新しい見積を作る" : "初回設定をはじめる"}
              </button>
            </div>
            <div className="hero-paper-stack" aria-hidden="true">
              <div className="hero-paper-back" />
              <div className="hero-paper">
                <span className="hero-paper-icon">
                  <FileText />
                </span>
                <i />
                <i />
                <i />
                <span className="hero-paper-total">¥</span>
              </div>
            </div>
          </section>

          <section aria-label="帳票の件数" className="document-cards">
            {DOCUMENT_CARDS.map(({ type, to, label, icon: Icon, color }) => (
              <Link to={to} className="document-card" key={type}>
                <span className={`feature-icon icon-${color}`}>
                  <Icon aria-hidden="true" />
                </span>
                <div>
                  <span>{label}</span>
                  <strong>
                    {counts[type].toLocaleString("ja-JP")}
                    <small>件</small>
                  </strong>
                </div>
                <ArrowRight className="document-card-arrow" aria-hidden="true" />
              </Link>
            ))}
          </section>

          <section className="surface recent-section" aria-labelledby="recent-heading">
            <div className="section-heading">
              <h2 id="recent-heading">最近更新した帳票</h2>
              <Link className="text-link" to="/estimates">
                見積書一覧
                <ArrowRight aria-hidden="true" />
              </Link>
            </div>
            {documents.length ? (
              <DocumentTable documents={documents.slice(0, 5)} showType />
            ) : (
              <div className="empty-state">
                <span className="feature-icon icon-mint">
                  <FileText aria-hidden="true" />
                </span>
                <p>作成した帳票がここに表示されます。</p>
              </div>
            )}
          </section>

          {data.onboardingCompleted && (
            <section aria-labelledby="home-quick-actions">
              <h2 id="home-quick-actions" className="section-label">
                クイック操作
              </h2>
              <div className="action-row">
                <Link to="/clients/new" className="button">
                  <UserPlus aria-hidden="true" />
                  顧客を追加
                </Link>
                {!isIos && (
                  <>
                    <Link to="/inquiries" className="button">
                      <ScanText aria-hidden="true" />
                      問い合わせを読み取る
                    </Link>
                    <Link to="/csv-import" className="button">
                      <Upload aria-hidden="true" />
                      価格表を取り込む
                    </Link>
                  </>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
