import { ArrowLeft, Eye, FileCheck2, Plus, Save, Trash2, UserPlus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { issueDocument } from "@/application/commands/issue-document.command";
import {
  saveEstimateDraft,
  type SaveEstimateDraftLineInput,
} from "@/application/commands/save-estimate-draft.command";
import { getAppSettings } from "@/application/queries/get-app-settings.query";
import { getDocumentDraft } from "@/application/queries/get-document-draft.query";
import { listCatalogItems } from "@/application/queries/list-catalog-items.query";
import { listClients } from "@/application/queries/list-clients.query";
import { ConfirmDialog } from "@/components/feedback/ConfirmDialog";
import { ErrorBanner } from "@/components/feedback/ErrorBanner";
import { PageHeading } from "@/components/layout/PageHeading";
import type { CatalogItem } from "@/domain/catalog/types";
import type { Client } from "@/domain/clients/types";
import type { DocumentType } from "@/domain/documents/types";
import { calculateDocumentTotals } from "@/domain/tax/calculate-document-totals";
import type { PricingType, RoundingMode, TaxCategory } from "@/domain/tax/types";
import { isIos, iosStore } from "@/infrastructure/ios/ios";
import { useDatabase } from "@/infrastructure/database/use-database";
import { DOCUMENT_TYPE_LABELS } from "@/lib/formatting/document-labels";
import { formatYen } from "@/lib/formatting/money";

interface EditableLine extends SaveEstimateDraftLineInput {
  key: number;
}

interface EstimateForm {
  clientId: number | null;
  issueDate: string;
  dueDate: string;
  validUntil: string;
  pricingType: PricingType;
  discountYen: number;
  note: string;
  lines: EditableLine[];
}

let lineKeySeed = 0;
function newLine(data?: SaveEstimateDraftLineInput): EditableLine {
  return {
    catalogItemId: null,
    name: "",
    description: null,
    unit: null,
    quantity: 1,
    unitPriceYen: 0,
    taxCategory: "taxable_10",
    lineDiscountYen: 0,
    ...data,
    key: ++lineKeySeed,
  };
}

function initialForm(): EstimateForm {
  return {
    clientId: null,
    issueDate: "",
    dueDate: "",
    validUntil: "",
    pricingType: "tax_exclusive",
    discountYen: 0,
    note: "",
    lines: [newLine()],
  };
}

const LIST_PATHS: Record<DocumentType, string> = {
  estimate: "/estimates",
  invoice: "/invoices",
  delivery_note: "/deliveries",
  receipt: "/receipts",
};

export function EstimateEditorPage() {
  const { id } = useParams<{ id: string }>();
  return <EstimateEditor key={id ?? "new"} initialId={id ? Number(id) : null} />;
}

function EstimateEditor({ initialId }: { initialId: number | null }) {
  const db = useDatabase();
  const navigate = useNavigate();
  const [draftId, setDraftId] = useState(initialId);
  const [documentType, setDocumentType] = useState<DocumentType>("estimate");
  const [form, setForm] = useState(initialForm);
  const [savedForm, setSavedForm] = useState<EstimateForm | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [roundingMode, setRoundingMode] = useState<RoundingMode>("floor");
  const [savedRoundingMode, setSavedRoundingMode] = useState<RoundingMode | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "invalid" | "issued" | "error">(
    "loading",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [operation, setOperation] = useState<"save" | "preview" | "issue" | null>(null);
  const [showIssueConfirm, setShowIssueConfirm] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([
      listClients(db),
      listCatalogItems(db, { activeOnly: true }),
      getAppSettings(db),
      initialId === null ? Promise.resolve(null) : getDocumentDraft(db, initialId),
    ]).then(
      ([availableClients, catalog, settings, draft]) => {
        if (!active) return;
        if (initialId !== null && !draft) {
          setLoadState("invalid");
          return;
        }
        if (draft && draft.header.status !== "draft") {
          setLoadState("issued");
          return;
        }
        if (draft) {
          const fields = {
            clientId: draft.header.clientId,
            issueDate: draft.header.issueDate ?? "",
            dueDate: draft.header.dueDate ?? "",
            validUntil: draft.header.validUntil ?? "",
            pricingType: draft.header.pricingType,
            discountYen: draft.header.discountYen,
            note: draft.header.note ?? "",
            lines: draft.lines.length ? draft.lines.map(newLine) : [newLine()],
          };
          setForm(fields);
          setSavedForm(fields);
          setSavedRoundingMode(draft.header.roundingMode);
          setDocumentType(draft.header.documentType);
        }
        setClients(availableClients);
        setCatalogItems(catalog);
        setRoundingMode(settings.roundingMode);
        setLoadState("ready");
      },
      () => {
        if (active) setLoadState("error");
      },
    );
    return () => {
      active = false;
    };
  }, [db, initialId]);

  const totals = useMemo(() => {
    try {
      return calculateDocumentTotals(form.lines, {
        discountYen: form.discountYen,
        pricingType: form.pricingType,
        roundingMode,
      });
    } catch {
      return null;
    }
  }, [form.lines, form.discountYen, form.pricingType, roundingMode]);

  function updateForm(patch: Partial<EstimateForm>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function updateLine(key: number, patch: Partial<EditableLine>) {
    setForm((current) => ({
      ...current,
      lines: current.lines.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    }));
  }

  function addLine(data?: SaveEstimateDraftLineInput) {
    const line = newLine(data);
    setForm((current) => ({ ...current, lines: [...current.lines, line] }));
  }

  function addCatalogLine(itemId: number) {
    const item = catalogItems.find(({ id }) => id === itemId);
    if (!item) return;
    const line = {
      catalogItemId: item.id,
      name: item.name,
      description: item.description,
      unit: item.unit,
      quantity: item.minQuantity ?? 1,
      unitPriceYen: item.unitPriceYen,
      taxCategory: item.taxCategory,
      lineDiscountYen: 0,
    };
    // 初期の空行は商品行に置き換える。入力済みの明細は追加する。
    const first = form.lines[0];
    if (
      form.lines.length === 1 &&
      first &&
      !first.name.trim() &&
      !first.unitPriceYen &&
      !first.lineDiscountYen &&
      first.quantity === 1
    ) {
      updateLine(first.key, line);
    } else {
      addLine(line);
    }
  }

  async function persistDraft(): Promise<number | null> {
    if (draftId !== null && form === savedForm && savedRoundingMode === roundingMode)
      return draftId;
    const result = await saveEstimateDraft(db, {
      ...form,
      id: draftId,
      issueDate: form.issueDate || null,
      dueDate: form.dueDate || null,
      validUntil: form.validUntil || null,
      note: form.note || null,
      lines: form.lines.map(({ key: _key, ...line }) => line),
    });
    if (!result.ok) {
      setErrorMessage(result.error.message);
      return null;
    }
    setSavedForm(form);
    setSavedRoundingMode(result.value.header.roundingMode);
    setRoundingMode(result.value.header.roundingMode);
    setDraftId(result.value.header.id);
    return result.value.header.id;
  }

  async function saveOrPreview(kind: "save" | "preview") {
    setOperation(kind);
    setErrorMessage(null);
    try {
      const id = await persistDraft();
      if (id === null) return;
      if (kind === "preview") {
        void navigate(`/documents/${id}/print`);
      } else if (initialId === null) {
        void navigate(`/estimates/${id}`, { replace: true, preventScrollReset: true });
      }
    } finally {
      setOperation(null);
    }
  }

  async function handleIssue() {
    setOperation("issue");
    setErrorMessage(null);
    try {
      const id = await persistDraft();
      if (id === null) return;
      const store = isIos ? await iosStore("status").catch(() => null) : null;
      if (isIos && !store) {
        setErrorMessage("購入状態を確認できませんでした。もう一度お試しください。");
        return;
      }
      const result = await issueDocument(db, id, store?.unlocked === false ? "ios_trial" : "full");
      if (result.ok) {
        void navigate(`/documents/${id}`);
      } else if (result.error.code === "purchase_required") {
        void navigate("/purchase", { state: { returnTo: `/estimates/${id}` } });
      } else {
        setErrorMessage(result.error.message);
      }
    } finally {
      setOperation(null);
      setShowIssueConfirm(false);
    }
  }

  if (loadState === "issued") return <Navigate replace to={`/documents/${initialId}`} />;
  if (loadState === "loading")
    return (
      <p role="status" className="muted">
        下書きを読み込み中…
      </p>
    );
  if (loadState === "invalid" || loadState === "error") {
    return (
      <div className="page">
        <ErrorBanner
          message={
            loadState === "invalid"
              ? "書類が見つかりません。"
              : "編集に必要なデータを読み込めませんでした。"
          }
        />
        <Link to="/estimates">見積書一覧へ戻る</Link>
      </div>
    );
  }

  const documentLabel = DOCUMENT_TYPE_LABELS[documentType];
  const editing = operation !== null;
  const customer = clients.find(({ id }) => id === form.clientId);
  // 空行が残ると、金額の根拠がない帳票になる。下書きの段階では入力途中の保存を許可する。
  const readyToIssue = Boolean(customer && totals && form.lines.every((line) => line.name.trim()));
  const issueHint = !customer
    ? "発行する前に顧客を選択してください。"
    : !totals
      ? "数量・単価・値引きの入力を確認してください。"
      : !readyToIssue
        ? "すべての明細に品目名を入力してください。"
        : null;

  return (
    <div className="page estimate-page">
      <Link className="text-link editor-breadcrumb" to={LIST_PATHS[documentType]}>
        <ArrowLeft aria-hidden="true" />
        {documentLabel}一覧
      </Link>
      <PageHeading title={draftId === null ? "新しい見積書" : `${documentLabel}(下書き)を編集`} />
      <div className="estimate-layout">
        <fieldset className="estimate-fields" disabled={editing}>
          <section className="surface panel" aria-labelledby="estimate-recipient">
            <h2 id="estimate-recipient">宛先と日付</h2>
            <div className="field">
              <label htmlFor="estimate-client">顧客</label>
              <select
                id="estimate-client"
                value={form.clientId ?? ""}
                onChange={(event) =>
                  updateForm({ clientId: event.target.value ? Number(event.target.value) : null })
                }
              >
                <option value="">顧客を選択</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
              {clients.length === 0 && (
                <Link className="text-link" to="/clients/new">
                  <UserPlus aria-hidden="true" />
                  顧客を登録する
                </Link>
              )}
            </div>
            <div className="estimate-options">
              <div className="field">
                <label htmlFor="estimate-issue-date">発行予定日</label>
                <input
                  id="estimate-issue-date"
                  type="date"
                  value={form.issueDate}
                  onChange={(event) => updateForm({ issueDate: event.target.value })}
                />
              </div>
              {documentType === "estimate" && (
                <div className="field">
                  <label htmlFor="estimate-valid-until">有効期限</label>
                  <input
                    id="estimate-valid-until"
                    type="date"
                    value={form.validUntil}
                    onChange={(event) => updateForm({ validUntil: event.target.value })}
                  />
                </div>
              )}
              {documentType === "invoice" && (
                <div className="field">
                  <label htmlFor="estimate-due-date">支払期限</label>
                  <input
                    id="estimate-due-date"
                    type="date"
                    value={form.dueDate}
                    onChange={(event) => updateForm({ dueDate: event.target.value })}
                  />
                </div>
              )}
              <div className="field">
                <label htmlFor="estimate-pricing-type">税の表示方法</label>
                <select
                  id="estimate-pricing-type"
                  value={form.pricingType}
                  onChange={(event) =>
                    updateForm({ pricingType: event.target.value as PricingType })
                  }
                >
                  <option value="tax_exclusive">税抜</option>
                  <option value="tax_inclusive">税込</option>
                </select>
              </div>
            </div>
          </section>

          <section className="surface panel" aria-labelledby="estimate-lines-heading">
            <div className="section-heading">
              <h2 id="estimate-lines-heading">明細</h2>
              <span className="muted">{form.lines.length}項目</span>
            </div>
            <div className="estimate-lines">
              {form.lines.map((line, index) => (
                <fieldset className="estimate-line" key={line.key} aria-label={`明細 ${index + 1}`}>
                  <label className="line-field line-name">
                    品目
                    <input
                      aria-label="品目名"
                      placeholder="例：デザイン制作費"
                      value={line.name}
                      onChange={(event) => updateLine(line.key, { name: event.target.value })}
                    />
                  </label>
                  <label className="line-field">
                    数量
                    <input
                      inputMode="numeric"
                      value={line.quantity || ""}
                      onChange={(event) =>
                        updateLine(line.key, { quantity: Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="line-field">
                    単価<span className="sr-only">（円）</span>
                    <input
                      aria-label="単価"
                      inputMode="numeric"
                      placeholder="0"
                      value={line.unitPriceYen || ""}
                      onChange={(event) =>
                        updateLine(line.key, { unitPriceYen: Number(event.target.value) })
                      }
                    />
                  </label>
                  <label className="line-field">
                    税区分
                    <select
                      value={line.taxCategory}
                      onChange={(event) =>
                        updateLine(line.key, { taxCategory: event.target.value as TaxCategory })
                      }
                    >
                      <option value="taxable_10">10%</option>
                      <option value="taxable_8">8%</option>
                      <option value="tax_exempt">非課税</option>
                    </select>
                  </label>
                  <label className="line-field">
                    明細値引き
                    <input
                      inputMode="numeric"
                      placeholder="0"
                      value={line.lineDiscountYen || ""}
                      onChange={(event) =>
                        updateLine(line.key, { lineDiscountYen: Number(event.target.value) })
                      }
                    />
                  </label>
                  <button
                    className="icon-button button-quiet"
                    type="button"
                    aria-label={`明細${index + 1}を削除`}
                    title="明細を削除"
                    disabled={form.lines.length === 1}
                    onClick={() =>
                      updateForm({ lines: form.lines.filter(({ key }) => key !== line.key) })
                    }
                  >
                    <Trash2 aria-hidden="true" />
                  </button>
                </fieldset>
              ))}
            </div>
            <div className="action-row">
              <button type="button" onClick={() => addLine()}>
                <Plus aria-hidden="true" />
                明細を追加
              </button>
              {catalogItems.length > 0 && (
                <select
                  aria-label="価格表から追加"
                  value=""
                  onChange={(event) => addCatalogLine(Number(event.target.value))}
                >
                  <option value="">価格表から追加…</option>
                  {catalogItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}（{formatYen(item.unitPriceYen)}）
                    </option>
                  ))}
                </select>
              )}
            </div>
          </section>

          <section className="surface panel" aria-labelledby="estimate-notes-heading">
            <h2 id="estimate-notes-heading">値引き・備考</h2>
            <div className="field">
              <label htmlFor="estimate-discount">全体値引き（円）</label>
              <input
                id="estimate-discount"
                inputMode="numeric"
                placeholder="0"
                value={form.discountYen || ""}
                onChange={(event) => updateForm({ discountYen: Number(event.target.value) })}
              />
            </div>
            <div className="field">
              <label htmlFor="estimate-note">備考</label>
              <textarea
                id="estimate-note"
                value={form.note}
                onChange={(event) => updateForm({ note: event.target.value })}
              />
            </div>
          </section>
        </fieldset>

        <aside
          id="estimate-summary"
          className="surface panel estimate-summary"
          aria-label="合計と発行操作"
        >
          <h2>合計金額</h2>
          <div aria-live="polite">
            <p className="summary-total">{totals ? formatYen(totals.totalYen) : "—"}</p>
            {totals && (
              <dl className="summary-list">
                <div>
                  <dt>小計</dt>
                  <dd>{formatYen(totals.subtotalYen)}</dd>
                </div>
                <div>
                  <dt>消費税</dt>
                  <dd>{formatYen(totals.taxYen)}</dd>
                </div>
              </dl>
            )}
          </div>
          {issueHint && <p className="hint">{issueHint}</p>}
          {errorMessage && <ErrorBanner message={errorMessage} />}
          <div className="estimate-actions">
            <button
              className="button-primary"
              type="button"
              disabled={!readyToIssue || editing}
              onClick={() => setShowIssueConfirm(true)}
            >
              <FileCheck2 aria-hidden="true" />
              発行する
            </button>
            <button
              type="button"
              disabled={editing || !customer || !totals}
              onClick={() => void saveOrPreview("preview")}
            >
              <Eye aria-hidden="true" />
              プレビュー
            </button>
            <button type="button" disabled={editing} onClick={() => void saveOrPreview("save")}>
              <Save aria-hidden="true" />
              下書きを保存
            </button>
          </div>
          <p role="status" className="save-status">
            {editing
              ? "処理中…"
              : form === savedForm
                ? "下書きを保存しました"
                : "保存前の変更があります"}
          </p>
        </aside>
      </div>
      {isIos && (
        <div className="estimate-dock">
          <div>
            <span>合計金額</span>
            <strong>{totals ? formatYen(totals.totalYen) : "—"}</strong>
          </div>
          <button
            type="button"
            className="button-primary"
            onClick={() => {
              document.getElementById("estimate-summary")?.scrollIntoView({ block: "start" });
            }}
          >
            確認する
          </button>
        </div>
      )}
      <ConfirmDialog
        open={showIssueConfirm}
        title={`この${documentLabel}を発行しますか?`}
        description={`${customer?.name ?? ""}宛て · ${totals ? formatYen(totals.totalYen) : ""}。発行後は、会社情報・顧客情報・金額を変更できません。`}
        confirmLabel="発行する"
        onConfirm={handleIssue}
        onCancel={() => setShowIssueConfirm(false)}
      />
    </div>
  );
}
