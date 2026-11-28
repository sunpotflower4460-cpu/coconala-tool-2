import { PageHeading } from "@/components/layout/PageHeading";
import { useEffect, useState, type FormEvent } from "react";
import { saveCompany } from "@/application/commands/save-company.command";
import { getCompany } from "@/application/queries/get-company.query";
import { ErrorBanner } from "@/components/feedback/ErrorBanner";
import { Field } from "@/components/forms/Field";
import { SaveStatus, type SaveStatusValue } from "@/components/feedback/SaveStatus";
import type { CompanyInput } from "@/domain/shared/company";
import { useDatabase } from "@/infrastructure/database/use-database";

const EMPTY_FORM = {
  displayName: "",
  representativeName: "",
  postalCode: "",
  address: "",
  phone: "",
  email: "",
  invoiceRegistrationNumber: "",
  bankName: "",
  bankBranchName: "",
  bankAccountType: "",
  bankAccountNumber: "",
  bankAccountHolder: "",
  estimateValidDays: "30",
  paymentDueDays: "30",
  defaultNote: "",
};

type FormState = typeof EMPTY_FORM;

function toNullableText(value: string): string | null {
  return value.trim() === "" ? null : value;
}

function toNullableInt(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

interface CompanySettingsPageProps {
  onSaved?: () => void;
  embedded?: boolean;
}

export function CompanySettingsPage({ onSaved, embedded = false }: CompanySettingsPageProps) {
  const db = useDatabase();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatusValue>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    void getCompany(db).then((company) => {
      if (!company) return;
      setLogoPath(company.logoPath);
      setForm({
        displayName: company.displayName,
        representativeName: company.representativeName ?? "",
        postalCode: company.postalCode ?? "",
        address: company.address ?? "",
        phone: company.phone ?? "",
        email: company.email ?? "",
        invoiceRegistrationNumber: company.invoiceRegistrationNumber ?? "",
        bankName: company.bankName ?? "",
        bankBranchName: company.bankBranchName ?? "",
        bankAccountType: company.bankAccountType ?? "",
        bankAccountNumber: company.bankAccountNumber ?? "",
        bankAccountHolder: company.bankAccountHolder ?? "",
        estimateValidDays:
          company.estimateValidDays !== null ? String(company.estimateValidDays) : "",
        paymentDueDays: company.paymentDueDays !== null ? String(company.paymentDueDays) : "",
        defaultNote: company.defaultNote ?? "",
      });
    });
  }, [db]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (form.displayName.trim() === "") {
      setNameError("会社名・屋号を入力してください");
      return;
    }
    setNameError(null);
    setSaveStatus("saving");
    setErrorMessage(null);

    const input: CompanyInput = {
      displayName: form.displayName.trim(),
      representativeName: toNullableText(form.representativeName),
      postalCode: toNullableText(form.postalCode),
      address: toNullableText(form.address),
      phone: toNullableText(form.phone),
      email: toNullableText(form.email),
      invoiceRegistrationNumber: toNullableText(form.invoiceRegistrationNumber),
      bankName: toNullableText(form.bankName),
      bankBranchName: toNullableText(form.bankBranchName),
      bankAccountType: toNullableText(form.bankAccountType),
      bankAccountNumber: toNullableText(form.bankAccountNumber),
      bankAccountHolder: toNullableText(form.bankAccountHolder),
      logoPath,
      estimateValidDays: toNullableInt(form.estimateValidDays),
      paymentDueDays: toNullableInt(form.paymentDueDays),
      defaultNote: toNullableText(form.defaultNote),
    };

    const result = await saveCompany(db, input);
    if (!result.ok) {
      setSaveStatus("error");
      setErrorMessage(result.error.message);
      return;
    }
    setSaveStatus("saved");
    onSaved?.();
  }

  return (
    <div className={onSaved ? undefined : "page company-page"}>
      {embedded ? (
        <p>見積書に載せるご自身の情報です。会社名・屋号だけで登録できます。</p>
      ) : (
        <PageHeading
          title={onSaved ? "発行する人の情報を登録" : "会社情報"}
          description={
            onSaved
              ? "見積書に載せるご自身の会社名・屋号です。個人でお仕事をされている場合は、お名前でも登録できます。"
              : "見積書や請求書に記載する発行元の情報です。"
          }
        />
      )}
      {errorMessage && <ErrorBanner message={errorMessage} />}
      <form
        className="company-form"
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
      >
        <Field label="会社名・屋号" htmlFor="company-name" required error={nameError ?? undefined}>
          <input
            id="company-name"
            value={form.displayName}
            onChange={(event) => setForm({ ...form, displayName: event.target.value })}
          />
        </Field>
        <details className="surface panel company-form-section" open={!onSaved}>
          <summary>住所・連絡先・インボイス番号</summary>
          <div className="form-grid">
            <Field label="代表者名" htmlFor="company-representative">
              <input
                id="company-representative"
                value={form.representativeName}
                onChange={(event) => setForm({ ...form, representativeName: event.target.value })}
              />
            </Field>
            <Field label="郵便番号" htmlFor="company-postal">
              <input
                id="company-postal"
                value={form.postalCode}
                onChange={(event) => setForm({ ...form, postalCode: event.target.value })}
              />
            </Field>
            <Field label="住所" htmlFor="company-address">
              <input
                id="company-address"
                value={form.address}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
              />
            </Field>
            <Field label="電話番号" htmlFor="company-phone">
              <input
                id="company-phone"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
              />
            </Field>
            <Field label="メールアドレス" htmlFor="company-email">
              <input
                id="company-email"
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
              />
            </Field>
            <Field
              label="適格請求書発行事業者番号"
              htmlFor="company-invoice-number"
              hint="インボイス登録をしている場合のみ入力してください"
            >
              <input
                id="company-invoice-number"
                value={form.invoiceRegistrationNumber}
                onChange={(event) =>
                  setForm({ ...form, invoiceRegistrationNumber: event.target.value })
                }
              />
            </Field>
          </div>
        </details>
        <details className="surface panel company-form-section" open={!onSaved}>
          <summary>振込先</summary>
          <div className="form-grid">
            <Field label="振込先 銀行名" htmlFor="company-bank-name">
              <input
                id="company-bank-name"
                value={form.bankName}
                onChange={(event) => setForm({ ...form, bankName: event.target.value })}
              />
            </Field>
            <Field label="振込先 支店名" htmlFor="company-bank-branch">
              <input
                id="company-bank-branch"
                value={form.bankBranchName}
                onChange={(event) => setForm({ ...form, bankBranchName: event.target.value })}
              />
            </Field>
            <Field label="振込先 口座種別" htmlFor="company-bank-account-type">
              <input
                id="company-bank-account-type"
                value={form.bankAccountType}
                onChange={(event) => setForm({ ...form, bankAccountType: event.target.value })}
              />
            </Field>
            <Field label="振込先 口座番号" htmlFor="company-bank-account-number">
              <input
                id="company-bank-account-number"
                value={form.bankAccountNumber}
                onChange={(event) => setForm({ ...form, bankAccountNumber: event.target.value })}
              />
            </Field>
            <Field label="振込先 口座名義" htmlFor="company-bank-account-holder">
              <input
                id="company-bank-account-holder"
                value={form.bankAccountHolder}
                onChange={(event) => setForm({ ...form, bankAccountHolder: event.target.value })}
              />
            </Field>
          </div>
        </details>
        <details className="surface panel company-form-section" open={!onSaved}>
          <summary>帳票の初期値</summary>
          <div className="form-grid">
            <Field label="見積書の有効期限(日数)" htmlFor="company-estimate-valid-days">
              <input
                id="company-estimate-valid-days"
                inputMode="numeric"
                value={form.estimateValidDays}
                onChange={(event) => setForm({ ...form, estimateValidDays: event.target.value })}
              />
            </Field>
            <Field label="支払期限(日数)" htmlFor="company-payment-due-days">
              <input
                id="company-payment-due-days"
                inputMode="numeric"
                value={form.paymentDueDays}
                onChange={(event) => setForm({ ...form, paymentDueDays: event.target.value })}
              />
            </Field>
            <Field label="備考欄の定型文" htmlFor="company-default-note">
              <textarea
                id="company-default-note"
                value={form.defaultNote}
                onChange={(event) => setForm({ ...form, defaultNote: event.target.value })}
              />
            </Field>
          </div>
        </details>
        <div className="form-footer">
          <button type="submit" className="button-primary" disabled={saveStatus === "saving"}>
            {embedded ? "会社情報を登録する" : onSaved ? "保存して次へ" : "保存する"}
          </button>
          <SaveStatus status={saveStatus} errorMessage={errorMessage ?? undefined} />
        </div>
      </form>
    </div>
  );
}
