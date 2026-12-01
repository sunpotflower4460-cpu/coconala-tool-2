import { ArrowLeft, Check, CreditCard } from "lucide-react";
import { ErrorBanner } from "@/components/feedback/ErrorBanner";
import { PageHeading } from "@/components/layout/PageHeading";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { iosStore } from "@/infrastructure/ios/ios";

export function PurchasePage() {
  const state: unknown = useLocation().state;
  const requestedPath = (state as { returnTo?: unknown } | null)?.returnTo;
  const returnTo =
    typeof requestedPath === "string" && /^\/(estimates|documents)\/\d+$/.test(requestedPath)
      ? requestedPath
      : "/estimates";
  const [unlocked, setUnlocked] = useState(false);
  const [price, setPrice] = useState<string>();
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void iosStore("offer")
      .then(
        (state) => {
          if (!active) return;
          setUnlocked(state.unlocked);
          setPrice(state.price);
        },
        () => {
          if (active)
            setError("価格を読み込めませんでした。通信環境を確認して再度お試しください。");
        },
      )
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleStore(action: "offer" | "purchase" | "restore") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const state = await iosStore(action);
      setUnlocked(state.unlocked);
      if (state.price) setPrice(state.price);
      if (state.outcome === "pending") setMessage("購入の承認を待っています。");
      if (action === "restore" && !state.unlocked) {
        setMessage("このApple Accountの購入履歴に買い切り版が見つかりませんでした。");
      }
    } catch (reason) {
      setError(typeof reason === "string" ? reason : "App Storeに接続できませんでした。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page purchase-page">
      <Link className="text-link editor-breadcrumb" to={returnTo}>
        <ArrowLeft aria-hidden="true" />
        {returnTo === "/estimates" ? "見積書一覧へ" : "書類に戻る"}
      </Link>
      <PageHeading title="買い切り版" />
      <section className="surface panel purchase-card">
        <span className="feature-icon icon-mint">
          <CreditCard aria-hidden="true" />
        </span>
        <h2>すべての帳票を作成</h2>
        <p className="muted">無料で見積書を1件発行できます。買い切り購入のお支払いは1回です。</p>
        <ul className="purchase-benefits">
          <li>
            <Check aria-hidden="true" />
            2件目以降の見積書を発行
          </li>
          <li>
            <Check aria-hidden="true" />
            請求書・納品書・領収書を作成
          </li>
        </ul>
        {unlocked ? (
          <p className="purchase-success" role="status">
            購入済みです。すべての帳票を作成できます。
          </p>
        ) : (
          <div className="ios-actions">
            {price ? (
              <button
                className="button-primary"
                type="button"
                disabled={busy}
                onClick={() => void handleStore("purchase")}
              >
                {price}で購入する
              </button>
            ) : (
              <button
                className="button-primary"
                type="button"
                disabled={busy}
                onClick={() => void handleStore("offer")}
              >
                {busy ? "価格を確認中…" : "価格を確認する"}
              </button>
            )}
            <button type="button" disabled={busy} onClick={() => void handleStore("restore")}>
              購入を復元する
            </button>
          </div>
        )}
        {message && <p role="status">{message}</p>}
        {error && <ErrorBanner message={error} />}
        <p className="purchase-legal">
          <Link className="text-link" to="/privacy">
            プライバシーポリシー
          </Link>
        </p>
      </section>
    </div>
  );
}
