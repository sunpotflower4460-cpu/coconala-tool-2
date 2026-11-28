import { ArrowLeft, Printer, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { getAppSettings } from "@/application/queries/get-app-settings.query";
import { getCompany } from "@/application/queries/get-company.query";
import { getDocument } from "@/application/queries/get-document.query";
import { getClient } from "@/application/queries/list-clients.query";
import {
  DocumentPrintLayout,
  type DocumentPrintLayoutProps,
} from "@/components/documents/DocumentPrintLayout";
import { ErrorBanner } from "@/components/feedback/ErrorBanner";
import { calculateDocumentTotals } from "@/domain/tax/calculate-document-totals";
import { isIos, shareIosPdf } from "@/infrastructure/ios/ios";
import { useDatabase } from "@/infrastructure/database/use-database";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; props: DocumentPrintLayoutProps }
  | { status: "error"; message: string };

export function DocumentPrintPage() {
  const db = useDatabase();
  const { id } = useParams<{ id: string }>();
  const documentId = Number(id);
  const arrival: unknown = useLocation().state;
  const fromDraft = (arrival as { fromDraft?: unknown } | null)?.fromDraft === true;
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const document = await getDocument(db, documentId);
      if (!document) {
        if (!cancelled) setState({ status: "error", message: "書類が見つかりません" });
        return;
      }

      const lineInputs = document.lines.map((line) => ({
        quantity: line.quantity,
        unitPriceYen: line.unitPriceYen,
        taxCategory: line.taxCategory,
        lineDiscountYen: line.lineDiscountYen,
      }));

      if (document.status === "draft") {
        const [company, client, settings] = await Promise.all([
          getCompany(db),
          document.clientId ? getClient(db, document.clientId) : Promise.resolve(null),
          getAppSettings(db),
        ]);
        if (!company || !client) {
          if (!cancelled) {
            setState({
              status: "error",
              message:
                "会社情報または顧客情報が未登録です。先に登録してからプレビューしてください。",
            });
          }
          return;
        }
        const totals = calculateDocumentTotals(lineInputs, {
          discountYen: document.discountYen,
          pricingType: document.pricingType,
          roundingMode: settings.roundingMode,
        });
        if (cancelled) return;
        setState({
          status: "ready",
          props: {
            documentType: document.documentType,
            documentNumber: document.documentNumber,
            status: document.status,
            issueDate: document.issueDate,
            validUntil: document.validUntil,
            dueDate: document.dueDate,
            company,
            client,
            pricingType: document.pricingType,
            lines: document.lines.map((line, index) => ({
              name: line.name,
              description: line.description,
              unit: line.unit,
              quantity: line.quantity,
              unitPriceYen: line.unitPriceYen,
              taxCategory: line.taxCategory,
              amountYen: totals.lines[index]?.amountYen ?? 0,
            })),
            subtotalYen: totals.subtotalYen,
            taxYen: totals.taxYen,
            totalYen: totals.totalYen,
            taxBreakdown: totals.taxBreakdown,
            discountYen: document.discountYen,
            note: document.note,
            isDraftPreview: true,
          },
        });
        return;
      }

      if (!document.companySnapshot || !document.clientSnapshot || !document.calculationSnapshot) {
        if (!cancelled) {
          setState({ status: "error", message: "発行時の記録が見つかりません" });
        }
        return;
      }

      const snapshot = document.calculationSnapshot;
      const lineTotals = calculateDocumentTotals(lineInputs, {
        discountYen: snapshot.discountYen,
        pricingType: snapshot.pricingType,
        roundingMode: snapshot.roundingMode,
      });
      if (cancelled) return;
      setState({
        status: "ready",
        props: {
          documentType: document.documentType,
          documentNumber: document.documentNumber,
          status: document.status,
          issueDate: document.issueDate,
          validUntil: document.validUntil,
          dueDate: document.dueDate,
          company: document.companySnapshot,
          client: document.clientSnapshot,
          pricingType: snapshot.pricingType,
          lines: document.lines.map((line, index) => ({
            name: line.name,
            description: line.description,
            unit: line.unit,
            quantity: line.quantity,
            unitPriceYen: line.unitPriceYen,
            taxCategory: line.taxCategory,
            amountYen: lineTotals.lines[index]?.amountYen ?? 0,
          })),
          subtotalYen: document.subtotalYen,
          taxYen: document.taxYen,
          totalYen: document.totalYen,
          taxBreakdown: snapshot.taxBreakdown,
          discountYen: snapshot.discountYen,
          note: document.note,
          isDraftPreview: false,
        },
      });
    }

    load().catch(() => {
      if (!cancelled) setState({ status: "error", message: "読み込みに失敗しました" });
    });

    return () => {
      cancelled = true;
    };
  }, [db, documentId]);

  if (state.status === "loading") {
    return <p style={{ padding: "2rem" }}>読み込み中…</p>;
  }
  if (state.status === "error") {
    return (
      <main className="onboarding-page">
        <ErrorBanner message={state.message} />
        <Link
          className="button"
          to={
            Number.isSafeInteger(documentId) && documentId > 0
              ? fromDraft
                ? `/estimates/${documentId}`
                : `/documents/${documentId}`
              : "/estimates"
          }
        >
          <ArrowLeft aria-hidden="true" />
          書類に戻る
        </Link>
      </main>
    );
  }

  async function handleShare(number: string | null) {
    setSharing(true);
    setShareError("");
    try {
      await shareIosPdf(documentId, number);
    } catch (reason) {
      setShareError(typeof reason === "string" ? reason : "PDFを共有できませんでした。");
    } finally {
      setSharing(false);
    }
  }

  return (
    <div className={`print-view${isIos ? " ios-print" : ""}`}>
      <div className="no-print print-toolbar">
        <Link
          className="button"
          to={state.props.isDraftPreview ? `/estimates/${documentId}` : `/documents/${documentId}`}
        >
          <ArrowLeft aria-hidden="true" />
          書類に戻る
        </Link>
        {isIos ? (
          !state.props.isDraftPreview && (
            <button
              className="button-primary"
              type="button"
              disabled={sharing}
              onClick={() => void handleShare(state.props.documentNumber)}
            >
              <Share2 aria-hidden="true" />
              PDFを共有する
            </button>
          )
        ) : (
          <button className="button-primary" type="button" onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            印刷・PDF保存
          </button>
        )}
        <div className="print-guidance">
          {state.props.isDraftPreview && (
            <p>下書きのプレビューです。正式な書類にするには、編集画面に戻って発行してください。</p>
          )}
          {!isIos && (
            <p>MacでPDFにするには、印刷画面の「PDF」メニューから「PDFとして保存」を選びます。</p>
          )}
          {isIos && !state.props.isDraftPreview && (
            <p>共有画面から、メールで送信したり「ファイル」に保存したりできます。</p>
          )}
        </div>
        {shareError && <ErrorBanner message={shareError} />}
      </div>
      <DocumentPrintLayout {...state.props} />
    </div>
  );
}
