import { ArrowLeft, ArrowRight, CircleCheck, Copy, Eye } from "lucide-react";
import { DocumentStatusBadge } from "@/components/documents/DocumentTable";
import { ConfirmDialog } from "@/components/feedback/ConfirmDialog";
import { PageHeading } from "@/components/layout/PageHeading";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { convertDocument } from "@/application/commands/convert-document.command";
import { duplicateDocument } from "@/application/commands/duplicate-document.command";
import { updateDocumentStatus } from "@/application/commands/update-document-status.command";
import { getDocument, type DocumentDetail } from "@/application/queries/get-document.query";
import {
  listDocumentEvents,
  type DocumentEvent,
} from "@/application/queries/list-document-events.query";
import { ErrorBanner } from "@/components/feedback/ErrorBanner";
import { canConvertDocument, isConvertibleStatus } from "@/domain/documents/conversion";
import { canTransitionDocumentStatus, type DocumentStatus } from "@/domain/documents/status";
import type { DocumentType } from "@/domain/documents/types";
import { isIos, iosStore } from "@/infrastructure/ios/ios";
import { useDatabase } from "@/infrastructure/database/use-database";
import { DOCUMENT_STATUS_LABELS, DOCUMENT_TYPE_LABELS } from "@/lib/formatting/document-labels";
import { formatYen } from "@/lib/formatting/money";

const CONVERSION_TARGETS: DocumentType[] = ["invoice", "delivery_note", "receipt"];

export function DocumentDetailPage() {
  const db = useDatabase();
  const navigate = useNavigate();
  const arrival: unknown = useLocation().state;
  const justIssued = (arrival as { justIssued?: unknown } | null)?.justIssued === true;
  const { id } = useParams<{ id: string }>();
  const documentId = Number(id);

  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [events, setEvents] = useState<DocumentEvent[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const reload = useCallback(() => {
    void Promise.all([getDocument(db, documentId), listDocumentEvents(db, documentId)]).then(
      ([value, history]) => {
        setDocument(value);
        setEvents(history);
        setLoaded(true);
      },
      () => {
        setErrorMessage("書類を読み込めませんでした。");
        setLoaded(true);
      },
    );
  }, [db, documentId]);

  useEffect(() => {
    reload();
  }, [reload]);

  async function handleStatusChange(toStatus: DocumentStatus) {
    setBusy(true);
    setErrorMessage(null);
    const result = await updateDocumentStatus(db, documentId, toStatus);
    setBusy(false);
    if (!result.ok) {
      setErrorMessage(result.error.message);
      return;
    }
    reload();
  }

  async function handleConvert(targetType: DocumentType) {
    setBusy(true);
    setErrorMessage(null);
    if (isIos) {
      const store = await iosStore("status").catch(() => null);
      if (!store) {
        setBusy(false);
        setErrorMessage("購入状態を確認できませんでした。もう一度お試しください。");
        return;
      }
      if (!store.unlocked) {
        setBusy(false);
        void navigate("/purchase", { state: { returnTo: `/documents/${documentId}` } });
        return;
      }
    }
    const result = await convertDocument(db, documentId, targetType);
    setBusy(false);
    if (!result.ok) {
      setErrorMessage(result.error.message);
      return;
    }
    void navigate(`/estimates/${result.value.id}`);
  }

  async function handleDuplicate() {
    setBusy(true);
    setErrorMessage(null);
    const result = await duplicateDocument(db, documentId);
    setBusy(false);
    if (!result.ok) {
      setErrorMessage(result.error.message);
      return;
    }
    void navigate(`/estimates/${result.value.id}`);
  }

  if (!document) {
    return loaded ? (
      <div className="page">
        <ErrorBanner message={errorMessage ?? "書類が見つかりません。"} />
        <Link to="/estimates">見積書一覧へ戻る</Link>
      </div>
    ) : (
      <p role="status">読み込み中…</p>
    );
  }

  if (document.status === "draft") {
    return (
      <div>
        <p>この書類はまだ下書きです。</p>
        <Link to={`/estimates/${document.id}`}>編集画面を開く</Link>
      </div>
    );
  }

  const label = DOCUMENT_TYPE_LABELS[document.documentType];
  const listPath = {
    estimate: "/estimates",
    invoice: "/invoices",
    delivery_note: "/deliveries",
    receipt: "/receipts",
  }[document.documentType];
  const conversions = isConvertibleStatus(document.status)
    ? CONVERSION_TARGETS.filter((target) => canConvertDocument(document.documentType, target))
    : [];
  const stateActions: [DocumentStatus, string][] = [
    ["approved", "承認する"],
    ["rejected", "却下する"],
    ["paid", "入金済みにする"],
    ["cancelled", "取消する"],
  ];
  const availableActions = stateActions.filter(([status]) =>
    canTransitionDocumentStatus(document.status, status),
  );

  return (
    <div className="page">
      <Link className="text-link editor-breadcrumb" to={listPath}>
        <ArrowLeft aria-hidden="true" />
        {label}一覧
      </Link>
      <PageHeading
        title={`${label} ${document.documentNumber ?? ""}`}
        actions={
          <Link className="button button-primary" to={`/documents/${document.id}/print`}>
            <Eye aria-hidden="true" />
            {isIos ? "PDFを確認・共有" : "PDF保存・印刷へ"}
          </Link>
        }
      />
      {errorMessage && <ErrorBanner message={errorMessage} />}
      {justIssued && (
        <div className="issued-message" role="status">
          <CircleCheck aria-hidden="true" />
          <div>
            <strong>{label}を発行しました</strong>
            <p>
              {isIos
                ? "「PDFを確認・共有」からお客様に送れます。"
                : "「PDF保存・印刷へ」からPDFにしてお客様に送れます。"}
            </p>
          </div>
        </div>
      )}
      <div className="surface panel">
        <dl className="document-overview">
          <div>
            <dt>顧客</dt>
            <dd>{document.clientSnapshot?.name ?? "—"}</dd>
          </div>
          <div>
            <dt>状態</dt>
            <dd>
              <DocumentStatusBadge status={document.status} />
            </dd>
          </div>
          <div>
            <dt>合計金額</dt>
            <dd className="summary-total">{formatYen(document.totalYen)}</dd>
          </div>
        </dl>
      </div>
      <section className="surface panel">
        <h2>帳票の操作</h2>
        <div className="action-row">
          {conversions.map((target) => (
            <button
              key={target}
              type="button"
              disabled={busy}
              onClick={() => void handleConvert(target)}
            >
              <ArrowRight aria-hidden="true" />
              {DOCUMENT_TYPE_LABELS[target]}に変換
            </button>
          ))}
          <button type="button" disabled={busy} onClick={() => void handleDuplicate()}>
            <Copy aria-hidden="true" />
            複製して下書きを作る
          </button>
        </div>
        {availableActions.length > 0 && (
          <div className="action-row status-actions">
            {availableActions.map(([status, action]) => (
              <button
                className={status === "cancelled" ? "button-quiet" : undefined}
                key={status}
                type="button"
                disabled={busy}
                onClick={() =>
                  status === "cancelled" ? setCancelOpen(true) : void handleStatusChange(status)
                }
              >
                {action}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="surface panel">
        <h2>履歴</h2>
        {events.length === 0 ? (
          <p className="muted">履歴はありません。</p>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>日時</th>
                  <th>内容</th>
                  <th>状態変化</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id}>
                    <td>{new Date(event.createdAt).toLocaleString("ja-JP")}</td>
                    <td>{event.note ?? event.eventType}</td>
                    <td>
                      {event.fromStatus && event.toStatus && event.fromStatus !== event.toStatus
                        ? `${DOCUMENT_STATUS_LABELS[event.fromStatus as DocumentStatus]} → ${DOCUMENT_STATUS_LABELS[event.toStatus as DocumentStatus]}`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <ConfirmDialog
        open={cancelOpen}
        title="この帳票を取り消しますか？"
        description="取り消した帳票は履歴に残り、状態を元に戻せません。"
        confirmLabel="取消する"
        onCancel={() => setCancelOpen(false)}
        onConfirm={async () => {
          await handleStatusChange("cancelled");
          setCancelOpen(false);
        }}
      />
    </div>
  );
}
