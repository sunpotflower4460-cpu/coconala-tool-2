import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import type { DocumentSummary } from "@/application/queries/list-documents.query";
import type { DocumentStatus } from "@/domain/documents/status";
import { DOCUMENT_STATUS_LABELS, DOCUMENT_TYPE_LABELS } from "@/lib/formatting/document-labels";
import { formatYen } from "@/lib/formatting/money";

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  return <span className={`status-badge status-${status}`}>{DOCUMENT_STATUS_LABELS[status]}</span>;
}

export function DocumentTable({
  documents,
  showType = false,
}: {
  documents: DocumentSummary[];
  showType?: boolean;
}) {
  return (
    <div className="data-table-wrap">
      <table className="data-table document-table">
        <thead>
          <tr>
            <th scope="col">書類番号</th>
            <th scope="col">顧客</th>
            <th scope="col">状態</th>
            <th className="number-cell" scope="col">
              合計金額
            </th>
            <th scope="col">更新日</th>
            <th scope="col" aria-label="操作" />
          </tr>
        </thead>
        <tbody>
          {documents.map((document) => (
            <tr key={document.id}>
              <td className="document-number">
                {showType && (
                  <span className="cell-caption">
                    {DOCUMENT_TYPE_LABELS[document.documentType]}
                  </span>
                )}
                <strong>{document.documentNumber ?? "(下書き)"}</strong>
              </td>
              <td className="document-client">{document.clientName ?? "顧客未選択"}</td>
              <td className="document-status">
                <DocumentStatusBadge status={document.status} />
              </td>
              <td className="document-total number-cell">{formatYen(document.totalYen)}</td>
              <td className="document-date">
                {new Date(document.updatedAt).toLocaleDateString("ja-JP")}
              </td>
              <td className="document-link">
                <Link
                  className="row-link"
                  to={
                    document.status === "draft"
                      ? `/estimates/${document.id}`
                      : `/documents/${document.id}`
                  }
                >
                  開く
                  <ArrowUpRight aria-hidden="true" />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
