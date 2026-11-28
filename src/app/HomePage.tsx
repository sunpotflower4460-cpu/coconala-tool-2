import { getVersion } from "@tauri-apps/api/app";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getAppSettings } from "@/application/queries/get-app-settings.query";
import { listDocuments } from "@/application/queries/list-documents.query";
import { isIos } from "@/infrastructure/ios/ios";
import { useDatabase } from "@/infrastructure/database/use-database";

export function HomePage() {
  const db = useDatabase();
  const [version, setVersion] = useState<string | null>(null);
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean | null>(null);
  const [recentEstimateCount, setRecentEstimateCount] = useState<number | null>(null);

  useEffect(() => {
    getVersion()
      .then(setVersion)
      .catch(() => setVersion(null));
    void getAppSettings(db).then((settings) =>
      setOnboardingCompleted(settings.onboardingCompleted),
    );
    void listDocuments(db, { documentType: "estimate" }).then((docs) =>
      setRecentEstimateCount(docs.length),
    );
  }, [db]);

  return (
    <div>
      <h1>見積・請求書デスク</h1>
      <p>
        {isIos
          ? "顧客情報や帳票はこのiPhoneに保存されます。"
          : "データはこのパソコンに保存されます。インターネットへ送信されません。"}
      </p>
      <p>バージョン: {version ?? "確認中..."}</p>

      {onboardingCompleted === false && (
        <div
          className="error-banner"
          role="status"
          style={{ background: "#eef6ff", color: "#1a5fb4", borderColor: "#1a5fb4" }}
        >
          <p>まだ初回設定が完了していません。</p>
          <Link to="/onboarding">
            <button type="button">初回設定をはじめる</button>
          </Link>
        </div>
      )}

      {onboardingCompleted && (
        <div>
          <p>見積書: {recentEstimateCount ?? "-"}件</p>

          <h2>今日やること</h2>
          <ul className="home-quick-actions">
            <li>
              <Link to="/estimates/new">
                <button type="button">新しい見積を作る</button>
              </Link>
            </li>
            {!isIos && (
              <li>
                <Link to="/inquiries">
                  <button type="button">問い合わせを読み取る</button>
                </Link>
              </li>
            )}
            <li>
              <Link to="/clients/new">
                <button type="button">顧客を追加</button>
              </Link>
            </li>
            {!isIos && (
              <li>
                <Link to="/csv-import">
                  <button type="button">価格表を取り込む</button>
                </Link>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
