import { Plus, Search } from "lucide-react";
import { PageHeading } from "@/components/layout/PageHeading";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { deleteCatalogItem } from "@/application/commands/catalog-item.commands";
import { listCatalogItems } from "@/application/queries/list-catalog-items.query";
import { ConfirmDialog } from "@/components/feedback/ConfirmDialog";
import { ErrorBanner } from "@/components/feedback/ErrorBanner";
import type { CatalogItem } from "@/domain/catalog/types";
import { useDatabase } from "@/infrastructure/database/use-database";
import { TAX_CATEGORY_LABELS } from "@/lib/formatting/document-labels";
import { formatYen } from "@/lib/formatting/money";

export function CatalogListPage() {
  const db = useDatabase();
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [search, setSearch] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);

  const [revision, setRevision] = useState(0);
  const [loadedSearch, setLoadedSearch] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void listCatalogItems(db, { search }).then(
      (results) => {
        if (active) {
          setItems(results);
          setLoadedSearch(search);
        }
      },
      () => {
        if (active) setErrorMessage("価格表の取得に失敗しました");
      },
    );
    return () => {
      active = false;
    };
  }, [db, revision, search]);

  async function handleDelete() {
    if (pendingDeleteId === null) return;
    const result = await deleteCatalogItem(db, pendingDeleteId);
    setPendingDeleteId(null);
    if (!result.ok) {
      setErrorMessage(result.error.message);
      return;
    }
    setErrorMessage(null);
    setRevision((current) => current + 1);
  }

  return (
    <div className="page">
      <PageHeading
        title="価格表"
        actions={
          <Link className="button button-primary" to="/catalog/new">
            <Plus aria-hidden="true" />
            新しい商品を登録
          </Link>
        }
      />
      {errorMessage && <ErrorBanner message={errorMessage} />}
      <section className="surface list-surface">
        <div className="list-toolbar">
          <label className="search-field">
            <Search aria-hidden="true" />
            <input
              type="search"
              aria-label="商品名で検索"
              placeholder="商品名で検索"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setErrorMessage(null);
              }}
            />
          </label>
          {loadedSearch === search && (
            <span className="result-count" role="status">
              {items.length}件
            </span>
          )}
        </div>
        {loadedSearch !== search ? (
          !errorMessage && (
            <p className="empty-state" role="status">
              読み込み中…
            </p>
          )
        ) : items.length === 0 ? (
          <p className="empty-state">
            {search ? "検索条件に一致する商品がありません。" : "登録されている商品がありません。"}
          </p>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table master-table">
              <thead>
                <tr>
                  <th>商品名</th>
                  <th>単価</th>
                  <th>単位</th>
                  <th>税区分</th>
                  <th>状態</th>
                  <th aria-hidden="true"></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{formatYen(item.unitPriceYen)}</td>
                    <td>{item.unit ?? "-"}</td>
                    <td>{TAX_CATEGORY_LABELS[item.taxCategory]}</td>
                    <td>{item.isActive ? "有効" : "無効"}</td>
                    <td>
                      <Link to={`/catalog/${item.id}/edit`} className="row-link">
                        編集
                      </Link>{" "}
                      <button
                        className="button-quiet"
                        type="button"
                        onClick={() => setPendingDeleteId(item.id)}
                      >
                        削除
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={pendingDeleteId !== null}
        title="この商品を削除しますか?"
        description="削除すると元に戻せません。過去の書類には影響しません。"
        confirmLabel="削除する"
        onConfirm={handleDelete}
        onCancel={() => setPendingDeleteId(null)}
      />
    </div>
  );
}
