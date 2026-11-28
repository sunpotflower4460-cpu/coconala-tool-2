import { Plus, Search } from "lucide-react";
import { PageHeading } from "@/components/layout/PageHeading";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { deleteClient } from "@/application/commands/client.commands";
import { listClients } from "@/application/queries/list-clients.query";
import { ConfirmDialog } from "@/components/feedback/ConfirmDialog";
import { ErrorBanner } from "@/components/feedback/ErrorBanner";
import type { Client } from "@/domain/clients/types";
import { useDatabase } from "@/infrastructure/database/use-database";

export function ClientListPage() {
  const db = useDatabase();
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);

  const [revision, setRevision] = useState(0);
  const [loadedSearch, setLoadedSearch] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void listClients(db, { search }).then(
      (results) => {
        if (active) {
          setClients(results);
          setLoadedSearch(search);
        }
      },
      () => {
        if (active) setErrorMessage("顧客一覧の取得に失敗しました");
      },
    );
    return () => {
      active = false;
    };
  }, [db, revision, search]);

  async function handleDelete() {
    if (pendingDeleteId === null) return;
    const result = await deleteClient(db, pendingDeleteId);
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
        title="顧客一覧"
        actions={
          <Link className="button button-primary" to="/clients/new">
            <Plus aria-hidden="true" />
            新しい顧客を登録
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
              aria-label="顧客名で検索"
              placeholder="顧客名で検索"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setErrorMessage(null);
              }}
            />
          </label>
          {loadedSearch === search && (
            <span className="result-count" role="status">
              {clients.length}件
            </span>
          )}
        </div>
        {loadedSearch !== search ? (
          !errorMessage && (
            <p className="empty-state" role="status">
              読み込み中…
            </p>
          )
        ) : clients.length === 0 ? (
          <p className="empty-state">
            {search ? "検索条件に一致する顧客がありません。" : "登録されている顧客がありません。"}
          </p>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table master-table">
              <thead>
                <tr>
                  <th>顧客名</th>
                  <th>担当者</th>
                  <th>電話番号</th>
                  <th aria-hidden="true"></th>
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => (
                  <tr key={client.id}>
                    <td>{client.name}</td>
                    <td>{client.contactName ?? "-"}</td>
                    <td>{client.phone ?? "-"}</td>
                    <td>
                      <Link to={`/clients/${client.id}/edit`} className="row-link">
                        編集
                      </Link>{" "}
                      <button
                        className="button-quiet"
                        type="button"
                        onClick={() => setPendingDeleteId(client.id)}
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
        title="この顧客を削除しますか?"
        description="削除すると元に戻せません。"
        confirmLabel="削除する"
        onConfirm={handleDelete}
        onCancel={() => setPendingDeleteId(null)}
      />
    </div>
  );
}
