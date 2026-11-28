import type { DatabasePort, TransactionStatement } from "@/application/ports/database";
import { documentEventStatementIfPreviousWriteAffected } from "@/application/commands/document-events.helper";
import { toAppError, type AppError } from "@/application/errors";
import { getAppSettings } from "@/application/queries/get-app-settings.query";
import { getCompany } from "@/application/queries/get-company.query";
import { getDocument, type DocumentDetail } from "@/application/queries/get-document.query";
import { getClient } from "@/application/queries/list-clients.query";
import { canTransitionDocumentStatus } from "@/domain/documents/status";
import { formatDocumentNumber, nextDocumentSequence } from "@/domain/documents/document-number";
import { buildCalculationSnapshot } from "@/domain/documents/snapshot";
import type { DocumentType } from "@/domain/documents/types";
import { calculateDocumentTotals } from "@/domain/tax/calculate-document-totals";
import type { AppSettings } from "@/domain/shared/app-settings";
import { err, ok, type Result } from "@/lib/result";

const PURCHASE_REQUIRED = {
  code: "purchase_required",
  message: "2件目の見積やほかの帳票の発行には買い切り購入が必要です。",
};

function prefixFor(documentType: DocumentType, settings: AppSettings): string {
  switch (documentType) {
    case "estimate":
      return settings.documentNumberPrefixEstimate;
    case "invoice":
      return settings.documentNumberPrefixInvoice;
    case "delivery_note":
      return settings.documentNumberPrefixDelivery;
    case "receipt":
      return settings.documentNumberPrefixReceipt;
  }
}

export async function issueDocument(
  db: DatabasePort,
  id: number,
  access: "full" | "ios_trial" = "full",
): Promise<Result<DocumentDetail, AppError>> {
  try {
    const document = await getDocument(db, id);
    if (!document) {
      return err({ code: "not_found", message: "書類が見つかりません" });
    }
    if (!canTransitionDocumentStatus(document.status, "issued")) {
      return err({ code: "not_issuable", message: "この書類は発行できる状態ではありません" });
    }
    if (access === "ios_trial" && document.documentType !== "estimate") {
      return err(PURCHASE_REQUIRED);
    }
    if (document.clientId === null) {
      return err({ code: "client_required", message: "発行する前に顧客を選択してください" });
    }

    const company = await getCompany(db);
    if (!company) {
      return err({ code: "company_required", message: "発行する前に会社情報を登録してください" });
    }
    const client = await getClient(db, document.clientId);
    if (!client) {
      return err({ code: "client_required", message: "選択されている顧客が見つかりません" });
    }

    const settings = await getAppSettings(db);
    const issuedAt = new Date();
    const issueDate =
      document.issueDate ??
      [
        issuedAt.getFullYear(),
        String(issuedAt.getMonth() + 1).padStart(2, "0"),
        String(issuedAt.getDate()).padStart(2, "0"),
      ].join("-");
    const year = Number(issueDate.slice(0, 4));
    const prefix = prefixFor(document.documentType, settings);

    const existingRows = await db.select<{ document_number: string }>(
      `SELECT document_number FROM documents WHERE document_type = ? AND document_number IS NOT NULL`,
      [document.documentType],
    );
    const sequence = nextDocumentSequence(
      existingRows.map((row) => row.document_number),
      prefix,
      year,
    );
    const documentNumber = formatDocumentNumber(prefix, year, sequence);

    const totals = calculateDocumentTotals(
      document.lines.map((line) => ({
        quantity: line.quantity,
        unitPriceYen: line.unitPriceYen,
        taxCategory: line.taxCategory,
        lineDiscountYen: line.lineDiscountYen,
      })),
      {
        discountYen: document.discountYen,
        pricingType: document.pricingType,
        roundingMode: document.roundingMode,
      },
    );
    const calculationSnapshot = buildCalculationSnapshot(totals, {
      pricingType: document.pricingType,
      roundingMode: document.roundingMode,
      discountYen: document.discountYen,
    });

    const now = issuedAt.toISOString();
    const statements: TransactionStatement[] = [
      {
        sql: `UPDATE documents SET
           status = 'issued', document_number = ?, issue_date = ?, subtotal_yen = ?, tax_yen = ?,
           total_yen = ?, company_snapshot_json = ?, client_snapshot_json = ?,
           calculation_snapshot_json = ?, issued_at = ?, updated_at = ?
         WHERE id = ? AND status = 'draft'
           AND (? = 0 OR EXISTS (SELECT 1 FROM app_settings WHERE id = 1 AND ios_trial_used = 0))`,
        params: [
          documentNumber,
          issueDate,
          totals.subtotalYen,
          totals.taxYen,
          totals.totalYen,
          JSON.stringify(company),
          JSON.stringify(client),
          JSON.stringify(calculationSnapshot),
          now,
          now,
          id,
          access === "ios_trial" ? 1 : 0,
        ],
      },
      documentEventStatementIfPreviousWriteAffected(id, "issue", document.status, "issued"),
    ];
    if (access === "ios_trial") {
      // 直前の履歴追加が成功した場合にだけ枠を消費する。3文は同じSQLite取引で実行する。
      statements.push({
        sql: "UPDATE app_settings SET ios_trial_used = 1 WHERE id = 1 AND changes() = 1",
      });
    }

    const results = await db.executeTransaction(statements);
    if ((results[0]?.rowsAffected ?? 0) !== 1) {
      if (access === "ios_trial") {
        const [trial] = await db.select<{ ios_trial_used: number }>(
          "SELECT ios_trial_used FROM app_settings WHERE id = 1",
        );
        if (trial?.ios_trial_used === 1) return err(PURCHASE_REQUIRED);
      }
      return err({
        code: "not_issuable",
        message: "この書類は発行できる状態ではありません",
      });
    }

    const issued = await getDocument(db, id);
    if (!issued) {
      return err({ code: "issue_failed", message: "発行処理に失敗しました" });
    }
    return ok(issued);
  } catch (error) {
    return err(toAppError(error, "発行処理に失敗しました"));
  }
}
