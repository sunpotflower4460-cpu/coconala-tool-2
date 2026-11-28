import { NavLink, Outlet } from "react-router-dom";
import { useState } from "react";
import { isIos } from "@/infrastructure/ios/ios";
import { RequireDatabase } from "@/infrastructure/database/RequireDatabase";

interface NavItem {
  to: string;
  label: string;
  end?: boolean;
  desktopOnly?: boolean;
}

interface NavGroup {
  label: string | null;
  items: NavItem[];
}

// 「作成」「帳票」「マスタ」「設定」でカテゴリ化し、次に何をすればいいかが
// 分かりやすいようにする。ホームのみ見出しなしで先頭に置く。
const NAV_GROUPS: NavGroup[] = [
  {
    label: null,
    items: [{ to: "/", label: "ホーム", end: true }],
  },
  {
    label: "作成",
    items: [
      { to: "/estimates/new", label: "新しい見積を作る" },
      { to: "/inquiries", label: "問い合わせ読み取り", desktopOnly: true },
    ],
  },
  {
    label: "帳票",
    items: [
      { to: "/estimates", label: "見積書" },
      { to: "/invoices", label: "請求書" },
      { to: "/deliveries", label: "納品書" },
      { to: "/receipts", label: "領収書" },
    ],
  },
  {
    label: "マスタ",
    items: [
      { to: "/clients", label: "顧客" },
      { to: "/catalog", label: "価格表" },
      { to: "/csv-import", label: "CSV取り込み", desktopOnly: true },
    ],
  },
  {
    label: "設定",
    items: [
      { to: "/settings/company", label: "会社情報" },
      { to: "/settings/ai", label: "AI設定", desktopOnly: true },
      { to: "/settings/data", label: "データ管理", desktopOnly: true },
      { to: "/help", label: "ヘルプ", desktopOnly: true },
      { to: "/version", label: "バージョン情報", desktopOnly: true },
    ],
  },
];

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className={isIos ? "app-shell ios-shell" : "app-shell"}>
      {isIos && (
        <header className="ios-header">
          <NavLink to="/" onClick={() => setMenuOpen(false)}>
            見積・請求書デスク
          </NavLink>
          <button
            type="button"
            aria-controls="app-nav"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            メニュー
          </button>
        </header>
      )}
      <nav id="app-nav" className="app-nav" aria-label="メインメニュー" hidden={isIos && !menuOpen}>
        {NAV_GROUPS.map((group, index) => (
          <div className="app-nav-group" key={group.label ?? `group-${index}`}>
            {group.label && <h2 className="app-nav-group-label">{group.label}</h2>}
            <ul>
              {group.items
                .filter((item) => !isIos || !item.desktopOnly)
                .map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={isIos ? () => setMenuOpen(false) : undefined}
                    >
                      {item.label}
                    </NavLink>
                  </li>
                ))}
            </ul>
          </div>
        ))}
        {isIos && (
          <NavLink to="/purchase" onClick={() => setMenuOpen(false)}>
            買い切り・購入の復元
          </NavLink>
        )}
      </nav>
      <main className="app-main">
        <RequireDatabase>
          <Outlet />
        </RequireDatabase>
      </main>
    </div>
  );
}
