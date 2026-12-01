import {
  Archive,
  Building2,
  CircleHelp,
  CreditCard,
  FilePlus2,
  FileText,
  Home,
  Info,
  Menu,
  Package,
  Receipt,
  ScanText,
  Settings2,
  Tags,
  Upload,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { RequireDatabase } from "@/infrastructure/database/RequireDatabase";
import { isIos } from "@/infrastructure/ios/ios";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  desktopOnly?: boolean;
}

const NAV_GROUPS: { label: string | null; items: NavItem[] }[] = [
  { label: null, items: [{ to: "/", label: "ホーム", icon: Home }] },
  {
    label: "作成",
    items: [
      { to: "/estimates/new", label: "新しい見積を作る", icon: FilePlus2 },
      { to: "/inquiries", label: "問い合わせ読み取り", icon: ScanText, desktopOnly: true },
    ],
  },
  {
    label: "帳票",
    items: [
      { to: "/estimates", label: "見積書", icon: FileText },
      { to: "/invoices", label: "請求書", icon: Receipt },
      { to: "/deliveries", label: "納品書", icon: Package },
      { to: "/receipts", label: "領収書", icon: CreditCard },
    ],
  },
  {
    label: "マスタ",
    items: [
      { to: "/clients", label: "顧客", icon: Users },
      { to: "/catalog", label: "価格表", icon: Tags },
      { to: "/csv-import", label: "CSV取り込み", icon: Upload, desktopOnly: true },
    ],
  },
  {
    label: "設定",
    items: [
      { to: "/settings/company", label: "会社情報", icon: Building2 },
      { to: "/settings/ai", label: "AI設定", icon: Settings2, desktopOnly: true },
      { to: "/settings/data", label: "データ管理", icon: Archive, desktopOnly: true },
      { to: "/help", label: "ヘルプ", icon: CircleHelp, desktopOnly: true },
      { to: "/version", label: "バージョン情報", icon: Info, desktopOnly: true },
    ],
  },
];

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    nav.current
      ?.querySelector<HTMLAnchorElement>(".nav-sections a")
      ?.focus({ preventScroll: true });
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButton.current?.focus();
    }
    const compact = window.matchMedia("(max-width: 760px)");
    function onViewportChange(event: MediaQueryListEvent) {
      if (!isIos && !event.matches) setMenuOpen(false);
    }
    compact.addEventListener("change", onViewportChange);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      compact.removeEventListener("change", onViewportChange);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className={`app-shell${isIos ? " ios-shell" : ""}${menuOpen ? " nav-open" : ""}`}>
      <header className="compact-header">
        <Link className="app-brand" to="/" onClick={closeMenu}>
          <span className="brand-icon">
            <FileText aria-hidden="true" />
          </span>
          <span>見積・請求書デスク</span>
        </Link>
        <button
          ref={menuButton}
          type="button"
          className="icon-button"
          aria-label={menuOpen ? "メニューを閉じる" : "メニューを開く"}
          aria-controls="app-nav"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </header>
      {menuOpen && <div className="nav-backdrop" onClick={closeMenu} aria-hidden="true" />}
      <nav ref={nav} id="app-nav" className="app-nav" aria-label="メインメニュー">
        <div className="sidebar-brand">
          <Link className="app-brand" to="/" onClick={closeMenu}>
            <span className="brand-icon">
              <FileText aria-hidden="true" />
            </span>
            <span>見積・請求書デスク</span>
          </Link>
        </div>
        <div className="nav-sections">
          {NAV_GROUPS.map((group) => (
            <div className="app-nav-group" key={group.label ?? "home"}>
              {group.label && <h2 className="app-nav-group-label">{group.label}</h2>}
              <ul>
                {group.items
                  .filter((item) => !isIos || !item.desktopOnly)
                  .map(({ to, label, icon: Icon }) => (
                    <li key={to}>
                      <NavLink to={to} end={to === "/" || to === "/estimates"} onClick={closeMenu}>
                        <Icon aria-hidden="true" />
                        {label}
                      </NavLink>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
          {isIos && (
            <>
              <NavLink to="/purchase" onClick={closeMenu}>
                <CreditCard aria-hidden="true" />
                買い切り・購入の復元
              </NavLink>
              <NavLink to="/about" onClick={closeMenu}>
                <Info aria-hidden="true" />
                アプリ情報・サポート
              </NavLink>
            </>
          )}
        </div>
        <div className="nav-storage">
          <span aria-hidden="true" />
          端末内に保存
        </div>
      </nav>
      <main className="app-main" inert={menuOpen}>
        <RequireDatabase>
          <Outlet />
        </RequireDatabase>
      </main>
      {isIos && (
        <nav className="tab-bar" aria-label="主要画面" inert={menuOpen}>
          <NavLink to="/" end>
            <Home aria-hidden="true" />
            ホーム
          </NavLink>
          <NavLink to="/estimates" end>
            <FileText aria-hidden="true" />
            見積書
          </NavLink>
          <NavLink to="/estimates/new" end className="tab-create">
            <FilePlus2 aria-hidden="true" />
            新規作成
          </NavLink>
          <NavLink to="/clients">
            <Users aria-hidden="true" />
            顧客
          </NavLink>
        </nav>
      )}
    </div>
  );
}
