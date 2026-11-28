import { FilePlus2, FileText, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listDocuments, type DocumentSummary } from "@/application/queries/list-documents.query";
import { DocumentTable } from "@/components/documents/DocumentTable";
import { ErrorBanner } from "@/components/feedback/ErrorBanner";
import { PageHeading } from "@/components/layout/PageHeading";
import type { DocumentType } from "@/domain/documents/types";
import { useDatabase } from "@/infrastructure/database/use-database";
import { DOCUMENT_STATUS_LABELS, DOCUMENT_TYPE_LABELS } from "@/lib/formatting/document-labels";

interface DocumentListPageProps {
  documentType: DocumentType;
  allowCreate?: boolean;
}

function normalizeSearch(value: string) {
  return value.normalize("NFKC").toLowerCase();
}

export function DocumentListPage({ documentType, allowCreate = false }: DocumentListPageProps) {
  const db = useDatabase();
  const [documents, setDocuments] = useState<DocumentSummary[]>();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loadError, setLoadError] = useState(false);
  const label = DOCUMENT_TYPE_LABELS[documentType];

  useEffect(() => {
    let active = true;
    setDocuments(undefined);
    setLoadError(false);
    void listDocuments(db, { documentType }).then(
      (result) => {
        if (active) setDocuments(result);
      },
      () => {
        if (active) setLoadError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [db, documentType]);

  const query = normalizeSearch(search.trim());
  const filtered = documents?.filter(
    (document) =>
      (!status || document.status === status) &&
      normalizeSearch(`${document.documentNumber ?? ""} ${document.clientName ?? ""}`).includes(
        query,
      ),
  );
  const statuses = new Set(documents?.map((document) => document.status));

  return (
    <div className="page">
      <PageHeading
        title={`${label}一覧`}
        actions={
          allowCreate && (
            <Link to="/estimates/new" className="button button-primary">
              <FilePlus2 aria-hidden="true" />
              新しい見積書を作成
            </Link>
          )
        }
      />
      {loadError && <ErrorBanner message={`${label}一覧を読み込めませんでした。`} />}
      <section className="surface list-surface" aria-label={`${label}の検索結果`}>
        <div className="list-toolbar">
          <label className="search-field">
            <Search aria-hidden="true" />
            <input
              type="search"
              aria-label="顧客名・書類番号で検索"
              placeholder="顧客名・書類番号で検索"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <select
            aria-label="状態で絞り込む"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">すべての状態</option>
            {Array.from(statuses).map((value) => (
              <option key={value} value={value}>
                {DOCUMENT_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
          {filtered && (
            <span className="result-count" role="status">
              {filtered.length.toLocaleString("ja-JP")}件
            </span>
          )}
        </div>
        {filtered?.length ? (
          <DocumentTable documents={filtered} />
        ) : (
          !loadError && (
            <div className="empty-state">
              <span className="feature-icon icon-mint">
                <FileText aria-hidden="true" />
              </span>
              <p>
                {!documents
                  ? "読み込み中…"
                  : documents.length
                    ? "条件に一致する帳票がありません。"
                    : `まだ${label}がありません。`}
              </p>
              {documents?.length && !filtered?.length ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setStatus("");
                  }}
                >
                  絞り込みを解除
                </button>
              ) : null}
              {documents?.length === 0 && !allowCreate && (
                <Link
                  className="text-link"
                  to={documentType === "receipt" ? "/invoices" : "/estimates"}
                >
                  {documentType === "receipt" ? "請求書一覧から変換する" : "見積書一覧から変換する"}
                </Link>
              )}
            </div>
          )
        )}
      </section>
    </div>
  );
}
