import { ArrowLeft, Eye, FileCheck2, Plus, Save, Trash2, UserPlus } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Link,
  Navigate,
  useBlocker,
  useNavigate,
  useParams,
  type NavigateOptions,
} from "react-router-dom";
import { createClient } from "@/application/commands/client.commands";
import { issueDocument } from "@/application/commands/issue-document.command";
import {
  saveEstimateDraft,
  type SaveEstimateDraftLineInput,
} from "@/application/commands/save-estimate-draft.command";
import { getAppSettings } from "@/application/queries/get-app-settings.query";
import { getCompany } from "@/application/queries/get-company.query";
import { getDocumentDraft } from "@/application/queries/get-document-draft.query";
import { listCatalogItems } from "@/application/queries/list-catalog-items.query";
import { listClients } from "@/application/queries/list-clients.query";
import { ConfirmDialog } from "@/components/feedback/ConfirmDialog";
import { ErrorBanner } from "@/components/feedback/ErrorBanner";
import { PageHeading } from "@/components/layout/PageHeading";
import { CompanySettingsPage } from "@/features/companies/CompanySettingsPage";
import type { CatalogItem } from "@/domain/catalog/types";
import type { Client } from "@/domain/clients/types";
import type { DocumentType } from "@/domain/documents/types";
import { calculateDocumentTotals } from "@/domain/tax/calculate-document-totals";
import type { PricingType, RoundingMode, TaxCategory } from "@/domain/tax/types";
import { isIos, iosStore } from "@/infrastructure/ios/ios";
import { useDatabase } from "@/infrastructure/database/use-database";
import { DOCUMENT_TYPE_LABELS } from "@/lib/formatting/document-labels";
import { formatYen } from "@/lib/formatting/money";

interface EditableLine extends Omit<
  SaveEstimateDraftLineInput,
  "quantity" | "unitPriceYen" | "lineDiscountYen"
> {
  key: number;
  quantity: string;
  unitPriceYen: string;
  lineDiscountYen: string;
}

interface EstimateForm {
  clientId: number | null;
  issueDate: string;
  dueDate: string;
  validUntil: string;
  pricingType: PricingType;
  discountYen: string;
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
    taxCategory: "taxable_10",
    ...data,
    quantity: String(data?.quantity ?? 1),
    unitPriceYen: data && (data.name.trim() || data.unitPriceYen) ? String(data.unitPriceYen) : "",
    lineDiscountYen: data?.lineDiscountYen ? String(data.lineDiscountYen) : "",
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
    discountYen: "",
    note: "",
    lines: [newLine()],
  };
}

function parseWholeNumber(value: string) {
  const text = value.normalize("NFKC").trim();
  if (!/^(?:\d*|\d{1,3}(?:,\d{3})+)$/.test(text)) return NaN;
  const result = Number(text.replace(/,/g, ""));
  return Number.isSafeInteger(result) ? result : NaN;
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
  const [savedForm, setSavedForm] = useState(form);
  const [clients, setClients] = useState<Client[]>([]);
  const [hasCompany, setHasCompany] = useState(false);
  const [showClientForm, setShowClientForm] = useState(false);
  const [clientName, setClientName] = useState("");
  const [clientError, setClientError] = useState<string | null>(null);
  const [savingClient, setSavingClient] = useState(false);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [roundingMode, setRoundingMode] = useState<RoundingMode>("floor");
  const [savedRoundingMode, setSavedRoundingMode] = useState<RoundingMode | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "invalid" | "issued" | "error">(
    "loading",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [operation, setOperation] = useState<"save" | "preview" | "issue" | null>(null);
  const [showIssueConfirm, setShowIssueConfirm] = useState(false);
  const confirmedNavigation = useRef(false);
  const unsaved = form !== savedForm || clientName.trim() !== "";
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      unsaved && !confirmedNavigation.current && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!unsaved) return;
    function preventLosingChanges(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", preventLosingChanges);
    return () => window.removeEventListener("beforeunload", preventLosingChanges);
  }, [unsaved]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      listClients(db),
      listCatalogItems(db, { activeOnly: true }),
      getAppSettings(db),
      getCompany(db),
      initialId === null ? Promise.resolve(null) : getDocumentDraft(db, initialId),
    ]).then(
      ([availableClients, catalog, settings, company, draft]) => {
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
            discountYen: draft.header.discountYen ? String(draft.header.discountYen) : "",
            note: draft.header.note ?? "",
            lines: draft.lines.length ? draft.lines.map(newLine) : [newLine()],
          };
          setForm(fields);
          setSavedForm(fields);
          setSavedRoundingMode(draft.header.roundingMode);
          setDocumentType(draft.header.documentType);
        }
        setClients(availableClients);
        setHasCompany(Boolean(company));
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

  const parsedLines = useMemo(
    () =>
      form.lines.map(({ key: _key, ...line }) => ({
        ...line,
        quantity: parseWholeNumber(line.quantity),
        unitPriceYen: parseWholeNumber(line.unitPriceYen),
        lineDiscountYen: parseWholeNumber(line.lineDiscountYen),
      })),
    [form.lines],
  );
  const discountYen = parseWholeNumber(form.discountYen);
  const totals = useMemo(() => {
    if (
      !Number.isFinite(discountYen) ||
      parsedLines.some((line) => !Number.isFinite(line.lineDiscountYen))
    )
      return null;
    try {
      const result = calculateDocumentTotals(parsedLines, {
        discountYen,
        pricingType: form.pricingType,
        roundingMode,
      });
      return Number.isSafeInteger(result.totalYen) && Number.isSafeInteger(result.subtotalYen)
        ? result
        : null;
    } catch {
      return null;
    }
  }, [parsedLines, discountYen, form.pricingType, roundingMode]);

  function updateForm(patch: Partial<EstimateForm>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function updateLine(key: number, patch: Partial<EditableLine>) {
    setForm((current) => ({
      ...current,
      lines: current.lines.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    }));
  }

  function addLine(line = newLine()) {
    setForm((current) => ({ ...current, lines: [...current.lines, line] }));
  }

  function addCatalogLine(itemId: number) {
    const item = catalogItems.find(({ id }) => id === itemId);
    if (!item) return;
    const line = newLine({
      catalogItemId: item.id,
      name: item.name,
      description: item.description,
      unit: item.unit,
      quantity: item.minQuantity ?? 1,
      unitPriceYen: item.unitPriceYen,
      taxCategory: item.taxCategory,
      lineDiscountYen: 0,
    });
    // 初期の空行は商品行に置き換える。入力済みの明細は追加する。
    const first = form.lines[0];
    if (
      form.lines.length === 1 &&
      first &&
      !first.name.trim() &&
      !first.unitPriceYen &&
      !first.lineDiscountYen &&
      first.quantity === "1"
    ) {
      updateLine(first.key, { ...line, key: first.key });
    } else {
      addLine(line);
    }
  }

  async function registerClient(event: FormEvent) {
    event.preventDefault();
    const name = clientName.trim();
    if (!name || savingClient) {
      if (!name) setClientError("お客様の名前を入力してください。");
      return;
    }
    setSavingClient(true);
    setClientError(null);
    try {
      const result = await createClient(db, {
        name,
        contactName: null,
        postalCode: null,
        address: null,
        phone: null,
        email: null,
        note: null,
      });
      if (!result.ok) {
        setClientError(result.error.message);
        return;
      }
      setClients((current) =>
        [...current, result.value].sort((left, right) => left.name.localeCompare(right.name, "ja")),
      );
      updateForm({ clientId: result.value.id });
      setShowClientForm(false);
      setClientName("");
      requestAnimationFrame(() => document.getElementById("estimate-client")?.focus());
    } finally {
      setSavingClient(false);
    }
  }

  function leaveAfterSaving(path: string, options?: NavigateOptions) {
    confirmedNavigation.current = true;
    try {
      void navigate(path, options);
    } finally {
      confirmedNavigation.current = false;
    }
  }

  async function persistDraft(): Promise<number | null> {
    if (!totals) return null;
    if (draftId !== null && form === savedForm && savedRoundingMode === roundingMode)
      return draftId;
    const result = await saveEstimateDraft(db, {
      ...form,
      id: draftId,
      issueDate: form.issueDate || null,
      dueDate: form.dueDate || null,
      validUntil: form.validUntil || null,
      note: form.note || null,
      discountYen,
      lines: parsedLines,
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
        leaveAfterSaving(`/documents/${id}/print`, {
          replace: initialId === null,
          state: { fromDraft: true },
        });
      } else if (initialId === null) {
        leaveAfterSaving(`/estimates/${id}`, { replace: true, preventScrollReset: true });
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
        leaveAfterSaving(`/documents/${id}`, { replace: true, state: { justIssued: true } });
      } else if (result.error.code === "purchase_required") {
        leaveAfterSaving("/purchase", { state: { returnTo: `/estimates/${id}` } });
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
  const editing = operation !== null || savingClient;
  const customer = clients.find(({ id }) => id === form.clientId);
  const completeLines = form.lines.every(
    (line) => line.name.trim() && line.quantity.trim() && line.unitPriceYen.trim(),
  );
  const readyToIssue = Boolean(hasCompany && customer && totals && completeLines);
  const issueHint = showClientForm
    ? "宛先の登録を済ませるか、キャンセルしてください。"
    : !totals
      ? "数量・単価・値引きは0以上の整数で入力し、値引き額が明細の合計を超えていないか確認してください。"
      : !hasCompany
        ? "発行する人の会社名・屋号を登録してください。"
        : !customer
          ? "宛先のお客様を選択または登録してください。"
          : !completeLines
            ? "各明細に品目名・数量・単価を入力してください。0円の品目は、単価に0を入力します。"
            : null;

  return (
    <div className="page estimate-page">
      <Link className="text-link editor-breadcrumb" to={LIST_PATHS[documentType]}>
        <ArrowLeft aria-hidden="true" />
        {documentLabel}一覧
      </Link>
      <PageHeading
        title={draftId === null ? "新しい見積書" : `${documentLabel}(下書き)を編集`}
        description="入力の途中で下書きを保存できます。発行した書類は、PDFにしてお客様に送れます。"
      />
      <div className="estimate-layout">
        <fieldset className="estimate-fields" disabled={editing}>
          {!hasCompany && (
            <section className="surface panel editor-company" aria-labelledby="estimate-company">
              <h2 id="estimate-company">発行する人の情報を登録</h2>
              <CompanySettingsPage
                embedded
                onSaved={() => {
                  setHasCompany(true);
                  requestAnimationFrame(() => document.getElementById("estimate-client")?.focus());
                }}
              />
            </section>
          )}
          <section className="surface panel" aria-labelledby="estimate-recipient">
            <h2 id="estimate-recipient">宛先と日付</h2>
            <div className="field">
              <label htmlFor="estimate-client">宛先のお客様</label>
              <select
                id="estimate-client"
                value={form.clientId ?? ""}
                onChange={(event) =>
                  updateForm({ clientId: event.target.value ? Number(event.target.value) : null })
                }
              >
                <option value="">{clients.length ? "お客様を選択" : "お客様が未登録です"}</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </div>
            {showClientForm ? (
              <form className="inline-client-form" onSubmit={(event) => void registerClient(event)}>
                <div className="field">
                  <label htmlFor="estimate-client-name">お客様の名前・会社名</label>
                  <input
                    id="estimate-client-name"
                    autoFocus
                    value={clientName}
                    placeholder="例　青空商店"
                    onChange={(event) => {
                      setClientName(event.target.value);
                      setClientError(null);
                    }}
                    aria-invalid={clientError ? true : undefined}
                    aria-describedby={clientError ? "estimate-client-error" : undefined}
                  />
                  {clientError && (
                    <span id="estimate-client-error" className="field-error" role="alert">
                      {clientError}
                    </span>
                  )}
                </div>
                <div className="action-row">
                  <button type="submit" className="button-primary">
                    {savingClient ? "登録中…" : "登録して宛先にする"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowClientForm(false);
                      setClientName("");
                      setClientError(null);
                      requestAnimationFrame(() =>
                        document.getElementById("estimate-new-client")?.focus(),
                      );
                    }}
                  >
                    キャンセル
                  </button>
                </div>
              </form>
            ) : (
              <div className="editor-client-action">
                <button
                  id="estimate-new-client"
                  className={clients.length ? undefined : "button-primary"}
                  type="button"
                  onClick={() => setShowClientForm(true)}
                >
                  <UserPlus aria-hidden="true" />
                  新しいお客様を登録
                </button>
              </div>
            )}
            <div className="estimate-options">
              <div className="field">
                <label htmlFor="estimate-issue-date">発行予定日</label>
                <input
                  id="estimate-issue-date"
                  type="date"
                  aria-describedby="estimate-issue-date-hint"
                  value={form.issueDate}
                  onChange={(event) => updateForm({ issueDate: event.target.value })}
                />
                <span id="estimate-issue-date-hint" className="hint">
                  空欄なら発行時の日付を使用
                </span>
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
                <label htmlFor="estimate-pricing-type">単価に消費税を含むか</label>
                <select
                  id="estimate-pricing-type"
                  value={form.pricingType}
                  onChange={(event) =>
                    updateForm({ pricingType: event.target.value as PricingType })
                  }
                >
                  <option value="tax_exclusive">税抜（税を加える）</option>
                  <option value="tax_inclusive">税込（税を含む）</option>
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
                      aria-invalid={Number.isNaN(parsedLines[index]?.quantity)}
                      value={line.quantity}
                      onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
                    />
                  </label>
                  <label className="line-field">
                    単価<span className="sr-only">（円）</span>
                    <input
                      aria-label="単価"
                      inputMode="numeric"
                      placeholder="例 10000"
                      aria-invalid={Number.isNaN(parsedLines[index]?.unitPriceYen)}
                      value={line.unitPriceYen}
                      onChange={(event) =>
                        updateLine(line.key, { unitPriceYen: event.target.value })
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
                      aria-invalid={Number.isNaN(parsedLines[index]?.lineDiscountYen)}
                      value={line.lineDiscountYen}
                      onChange={(event) =>
                        updateLine(line.key, { lineDiscountYen: event.target.value })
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
                aria-invalid={Number.isNaN(discountYen)}
                value={form.discountYen}
                onChange={(event) => updateForm({ discountYen: event.target.value })}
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
          tabIndex={-1}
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
          {issueHint && <p className="editor-check">{issueHint}</p>}
          {errorMessage && <ErrorBanner message={errorMessage} />}
          <div className="estimate-actions">
            <button
              className="button-primary"
              type="button"
              disabled={!readyToIssue || editing || showClientForm}
              onClick={() => setShowIssueConfirm(true)}
            >
              <FileCheck2 aria-hidden="true" />
              発行する
            </button>
            <button
              type="button"
              disabled={editing || showClientForm || !hasCompany || !customer || !totals}
              onClick={() => void saveOrPreview("preview")}
            >
              <Eye aria-hidden="true" />
              PDFの見た目を確認
            </button>
            <button
              type="button"
              disabled={editing || showClientForm || !totals}
              onClick={() => void saveOrPreview("save")}
            >
              <Save aria-hidden="true" />
              下書きを保存
            </button>
          </div>
          <p role="status" className="save-status">
            {editing
              ? "処理中…"
              : form !== savedForm
                ? "保存していない変更があります"
                : draftId === null
                  ? ""
                  : "下書きを保存しました"}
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
              const summary = document.getElementById("estimate-summary");
              summary?.focus({ preventScroll: true });
              summary?.scrollIntoView({ block: "start" });
            }}
          >
            発行・保存へ
          </button>
        </div>
      )}
      <ConfirmDialog
        open={showIssueConfirm && blocker.state !== "blocked"}
        title={`この${documentLabel}を発行しますか？`}
        description={`${customer?.name ?? ""}宛て · ${totals ? formatYen(totals.totalYen) : ""}。${totals?.totalYen === 0 ? "合計が0円です。金額を確認してから発行してください。" : ""}発行すると書類番号が付き、内容が確定します。お客様へはPDFを使ってご自身で送ります。`}
        confirmLabel="発行する"
        onConfirm={handleIssue}
        onCancel={() => setShowIssueConfirm(false)}
      />
      <ConfirmDialog
        open={blocker.state === "blocked"}
        title="保存していない変更があります"
        description="保存せずに移動すると、入力した変更は失われます。「編集を続ける」を選ぶと下書きを保存できます。"
        confirmLabel="保存せずに移動"
        cancelLabel="編集を続ける"
        onConfirm={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      />
    </div>
  );
}
