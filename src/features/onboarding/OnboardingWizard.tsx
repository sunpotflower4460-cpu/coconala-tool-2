import { ArrowLeft, FileText } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createCatalogItem, updateCatalogItem } from "@/application/commands/catalog-item.commands";
import { createClient, updateClient } from "@/application/commands/client.commands";
import { saveEstimateDraft } from "@/application/commands/save-estimate-draft.command";
import { updateAppSettings } from "@/application/commands/update-app-settings.command";
import { getAppSettings } from "@/application/queries/get-app-settings.query";
import { ErrorBanner } from "@/components/feedback/ErrorBanner";
import { Field } from "@/components/forms/Field";
import { CompanySettingsPage } from "@/features/companies/CompanySettingsPage";
import type { AppSettingsInput } from "@/domain/shared/app-settings";
import type { RoundingMode } from "@/domain/tax/types";
import { isIos } from "@/infrastructure/ios/ios";
import { useDatabase } from "@/infrastructure/database/use-database";

type Step = "company" | "tax" | "client" | "catalog" | "practice" | "done";

const STEPS: Step[] = ["company", "tax", "client", "catalog", "practice", "done"];

const STEP_LABELS: Record<Step, string> = {
  company: "会社情報",
  tax: "税設定",
  client: "顧客登録",
  catalog: "商品・サービス登録",
  practice: "練習見積",
  done: "完了",
};

const visibleSteps = isIos ? STEPS.filter((step) => step !== "practice") : STEPS;

const ROUNDING_LABELS: Record<RoundingMode, string> = {
  floor: "切り捨て（初期設定）",
  round: "四捨五入",
  ceil: "切り上げ",
};

function isStep(value: string): value is Step {
  return (STEPS as string[]).includes(value);
}

export function OnboardingWizard() {
  const db = useDatabase();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("company");
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [roundingMode, setRoundingMode] = useState<RoundingMode>("floor");
  const [clientName, setClientName] = useState("");
  const [lastClientId, setLastClientId] = useState<number | null>(null);
  const [catalogName, setCatalogName] = useState("");
  const [catalogPrice, setCatalogPrice] = useState("");
  const [lastCatalogItemId, setLastCatalogItemId] = useState<number | null>(null);
  const [lastCatalogUnitPrice, setLastCatalogUnitPrice] = useState<number | null>(null);
  const [practiceEstimateId, setPracticeEstimateId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const stepContent = useRef<HTMLElement>(null);

  useEffect(() => {
    void getAppSettings(db).then(
      (settings) => {
        setRoundingMode(settings.roundingMode);
        if (!settings.onboardingCompleted && isStep(settings.onboardingStep)) {
          setStep(
            isIos && settings.onboardingStep === "practice" ? "done" : settings.onboardingStep,
          );
        }
        setLoaded(true);
      },
      () => setLoadFailed(true),
    );
  }, [db]);

  useEffect(() => {
    if (loaded) stepContent.current?.focus();
  }, [loaded, step]);

  async function saveStep(next: Step, changes: AppSettingsInput = {}) {
    const result = await updateAppSettings(db, { ...changes, onboardingStep: next });
    if (!result.ok) {
      setErrorMessage(result.error.message);
      return false;
    }
    setStep(next);
    return true;
  }

  async function runStep(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  }

  function goTo(next: Step) {
    void runStep(() => saveStep(next));
  }

  const requiredStep = step === "company" || step === "tax";
  const progressSteps = requiredStep ? visibleSteps.slice(0, 2) : visibleSteps.slice(2);
  const currentIndex = progressSteps.indexOf(step);

  function handleSaveTax(event: FormEvent) {
    event.preventDefault();
    void runStep(() => handleFinish({ roundingMode }));
  }

  async function handleAddClient() {
    if (clientName.trim() === "") {
      setErrorMessage("お客様の名前を入力するか、「あとで登録」を選んでください。");
      return;
    }
    const input = {
      name: clientName.trim(),
      contactName: null,
      postalCode: null,
      address: null,
      phone: null,
      email: null,
      note: null,
    };
    const result = lastClientId
      ? await updateClient(db, lastClientId, input)
      : await createClient(db, input);
    if (!result.ok) {
      setErrorMessage(result.error.message);
      return;
    }
    setLastClientId(result.value.id);
    await saveStep("catalog");
  }

  async function handleAddCatalogItem() {
    if (catalogName.trim() === "") {
      setErrorMessage("商品・サービス名を入力するか、「あとで登録」を選んでください。");
      return;
    }
    const normalizedPrice = catalogPrice.normalize("NFKC").trim();
    const price = Number(normalizedPrice);
    if (!/^\d+$/.test(normalizedPrice) || !Number.isSafeInteger(price)) {
      setErrorMessage("単価は0以上の整数（円）で入力してください。");
      return;
    }
    const input = {
      name: catalogName.trim(),
      description: null,
      unit: null,
      unitPriceYen: price,
      costPriceYen: null,
      taxCategory: "taxable_10" as const,
      minQuantity: null,
      isActive: true,
    };
    const result = lastCatalogItemId
      ? await updateCatalogItem(db, lastCatalogItemId, input)
      : await createCatalogItem(db, input);
    if (!result.ok) {
      setErrorMessage(result.error.message);
      return;
    }
    setLastCatalogItemId(result.value.id);
    setLastCatalogUnitPrice(result.value.unitPriceYen);
    await saveStep(isIos ? "done" : "practice");
  }

  async function handleCreatePracticeEstimate() {
    if (lastClientId === null || lastCatalogItemId === null) return;
    const draft = await saveEstimateDraft(db, {
      id: practiceEstimateId,
      clientId: lastClientId,
      issueDate: null,
      dueDate: null,
      validUntil: null,
      pricingType: "tax_exclusive",
      discountYen: 0,
      note: "初回設定の練習で作成した見積です。自由に編集・削除して構いません。",
      lines: [
        {
          catalogItemId: lastCatalogItemId,
          name: catalogName.trim(),
          description: null,
          unit: null,
          quantity: 1,
          unitPriceYen: lastCatalogUnitPrice ?? 0,
          taxCategory: "taxable_10",
          lineDiscountYen: 0,
        },
      ],
    });
    if (!draft.ok) {
      setErrorMessage(draft.error.message);
      return;
    }
    setPracticeEstimateId(draft.value.header.id);
    await saveStep("done");
  }

  async function handleFinish(changes: AppSettingsInput = {}) {
    const completed = await saveStep("done", {
      ...changes,
      onboardingCompleted: true,
    });
    if (completed)
      void navigate(practiceEstimateId ? `/estimates/${practiceEstimateId}` : "/estimates/new");
  }

  if (!loaded)
    return (
      <div className="onboarding-page">
        {loadFailed ? (
          <ErrorBanner message="初回設定を読み込めませんでした。" />
        ) : (
          <p role="status">読み込み中…</p>
        )}
        <Link to="/">ホームに戻る</Link>
      </div>
    );

  return (
    <main className="onboarding-page">
      <header className="onboarding-header">
        <div className="app-brand">
          <span className="brand-icon">
            <FileText aria-hidden="true" />
          </span>
          見積・請求書デスク
        </div>
        <Link className="text-link" to="/">
          <ArrowLeft aria-hidden="true" />
          ホームに戻る
        </Link>
      </header>
      <div className="surface onboarding-steps">
        <p className="onboarding-step-caption">
          {requiredStep ? "必須の設定" : "追加の設定"} {currentIndex + 1} / {progressSteps.length}
        </p>
        <ol className="onboarding-progress" aria-label="初回設定の進み具合">
          {progressSteps.map((value, index) => (
            <li
              key={value}
              aria-current={value === step ? "step" : undefined}
              data-complete={index < currentIndex ? true : undefined}
            >
              <span className="step-label">{STEP_LABELS[value]}</span>
            </li>
          ))}
        </ol>
      </div>
      <section
        className="surface panel onboarding-step-content"
        ref={stepContent}
        tabIndex={-1}
        aria-label={STEP_LABELS[step]}
      >
        {step !== "company" && <h1>{STEP_LABELS[step]}</h1>}
        {errorMessage && <ErrorBanner message={errorMessage} />}
        <fieldset className="onboarding-step-fields" disabled={busy}>
          {step === "company" && <CompanySettingsPage onSaved={() => goTo("tax")} />}

          {step === "tax" && (
            <form onSubmit={handleSaveTax}>
              <p>
                消費税に1円未満の端数が出たときの計算方法です。すでに取引先との取り決めがある場合は、それに合わせてください。
              </p>
              <Field label="端数処理" htmlFor="onboarding-rounding-mode">
                <select
                  id="onboarding-rounding-mode"
                  value={roundingMode}
                  onChange={(event) => setRoundingMode(event.target.value as RoundingMode)}
                >
                  {(["floor", "round", "ceil"] as RoundingMode[]).map((mode) => (
                    <option key={mode} value={mode}>
                      {ROUNDING_LABELS[mode]}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="form-footer">
                <button type="button" onClick={() => goTo("company")}>
                  戻る
                </button>
                <button type="submit" className="button-primary">
                  保存して見積書を作る
                </button>
                <button
                  type="button"
                  onClick={() => void runStep(() => saveStep("client", { roundingMode }))}
                >
                  顧客・商品も先に登録する
                </button>
              </div>
            </form>
          )}

          {step === "client" && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void runStep(handleAddClient);
              }}
            >
              <p>見積書の宛先になるお客様を登録できます。見積書を作るときにも追加できます。</p>
              <Field label="顧客名" htmlFor="onboarding-client-name" hint="例: サンプル株式会社">
                <input
                  id="onboarding-client-name"
                  value={clientName}
                  onChange={(event) => setClientName(event.target.value)}
                />
              </Field>
              <div className="form-footer">
                <button type="button" onClick={() => goTo("tax")}>
                  戻る
                </button>{" "}
                <button type="submit" className="button-primary">
                  登録して次へ
                </button>{" "}
                <button type="button" onClick={() => goTo("catalog")}>
                  あとで登録
                </button>
              </div>
            </form>
          )}

          {step === "catalog" && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void runStep(handleAddCatalogItem);
              }}
            >
              <p>
                よく使う商品やサービスを登録すると、見積書の明細に呼び出せます。見積書に直接入力することもできます。
              </p>
              <Field
                label="商品・サービス名"
                htmlFor="onboarding-catalog-name"
                hint="例　動画編集・基本料金"
              >
                <input
                  id="onboarding-catalog-name"
                  value={catalogName}
                  onChange={(event) => setCatalogName(event.target.value)}
                />
              </Field>
              <Field label="単価(円)" htmlFor="onboarding-catalog-price">
                <input
                  id="onboarding-catalog-price"
                  inputMode="numeric"
                  value={catalogPrice}
                  onChange={(event) => setCatalogPrice(event.target.value)}
                />
              </Field>
              <div className="form-footer">
                <button type="button" onClick={() => goTo("client")}>
                  戻る
                </button>{" "}
                <button type="submit" className="button-primary">
                  登録して次へ
                </button>{" "}
                <button type="button" onClick={() => goTo(isIos ? "done" : "practice")}>
                  あとで登録
                </button>
              </div>
            </form>
          )}

          {step === "practice" && (
            <div>
              {lastClientId !== null && lastCatalogItemId !== null ? (
                <p>
                  登録した顧客と商品を使って、練習用の見積を1件作ってみましょう。内容はあとで自由に編集・削除できます。
                </p>
              ) : (
                <p>
                  この設定で登録した顧客と商品がそろうと、練習用の下書きを作れます。ここから最初の見積書に進むこともできます。
                </p>
              )}
              <button type="button" onClick={() => goTo("catalog")}>
                戻る
              </button>{" "}
              {lastClientId !== null && lastCatalogItemId !== null && (
                <button
                  type="button"
                  className="button-primary"
                  onClick={() => {
                    void runStep(handleCreatePracticeEstimate);
                  }}
                >
                  練習用の見積を作る
                </button>
              )}{" "}
              <button type="button" onClick={() => goTo("done")}>
                スキップして次へ
              </button>
            </div>
          )}

          {step === "done" && (
            <div>
              <p>
                準備ができました。
                {practiceEstimateId
                  ? "作成した練習見積を確認しましょう。"
                  : "最初の見積書を作りましょう。"}
              </p>
              <button
                type="button"
                className="button-primary"
                onClick={() => {
                  void runStep(() => handleFinish());
                }}
              >
                {practiceEstimateId ? "練習用の下書きを開く" : "見積書を作る"}
              </button>
            </div>
          )}
        </fieldset>
      </section>
    </main>
  );
}
