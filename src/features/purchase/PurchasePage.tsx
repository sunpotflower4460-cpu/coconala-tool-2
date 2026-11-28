import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { iosStore } from "@/infrastructure/ios/ios";

export function PurchasePage() {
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
    <div>
      <h1>買い切り版</h1>
      <p>
        見積書は1件まで無料で発行できます。買い切り版では見積書の発行件数の上限がなくなり、請求書・納品書・領収書も作成できます。
      </p>
      {unlocked ? (
        <p role="status">購入済みです。すべての帳票を作成できます。</p>
      ) : (
        <div className="ios-actions">
          {price ? (
            <button type="button" disabled={busy} onClick={() => void handleStore("purchase")}>
              {price}で購入する
            </button>
          ) : (
            <button type="button" disabled={busy} onClick={() => void handleStore("offer")}>
              価格を確認する
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => void handleStore("restore")}>
            購入を復元する
          </button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      <p>
        <Link to="/estimates">見積書一覧へ</Link>
      </p>
    </div>
  );
}
