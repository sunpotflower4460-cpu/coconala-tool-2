import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDocument } from "@/application/queries/get-document.query";
import { EstimateEditorPage } from "@/features/estimates/EstimateEditorPage";
import { DatabaseContext } from "@/infrastructure/database/use-database";
import { createTestDatabase } from "@/lib/test-utils/sqlite";
import type { DatabasePort } from "@/application/ports/database";

function renderEditor(db: DatabasePort, path: string) {
  const router = createMemoryRouter(
    [
      { path: "/estimates/new", element: <EstimateEditorPage /> },
      { path: "/estimates/:id", element: <EstimateEditorPage /> },
      { path: "/estimates", element: <h1>見積書一覧</h1> },
      { path: "/documents/:id", element: <h1>発行後の書類</h1> },
      { path: "/documents/:id/print", element: <h1>下書きプレビュー</h1> },
    ],
    { initialEntries: [path] },
  );
  render(
    <DatabaseContext.Provider value={{ status: "ready", db }}>
      <RouterProvider router={router} />
    </DatabaseContext.Provider>,
  );
  return router;
}

describe("EstimateEditorPage", () => {
  beforeEach(() => {
    // Node's Request rejects JSDOM's AbortSignal. These in-memory routes have no loaders to abort.
    vi.stubGlobal(
      "Request",
      class extends Request {
        constructor(input: RequestInfo | URL, init?: RequestInit) {
          super(input, { ...init, signal: undefined });
        }
      },
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  it.each([
    {
      scenario: "下書き保存後の明細編集",
      original: 10000,
      edited: 12000,
      total: 13200,
      rounding: "floor",
      displayTotal: "￥13,200",
    },
    {
      scenario: "下書き保存後の端数処理の変更",
      original: 5,
      edited: null,
      total: 6,
      rounding: "round",
      displayTotal: "￥6",
    },
  ])(
    "$scenario を反映した金額を確認し、その内容を発行する",
    async ({ original, edited, total, rounding, displayTotal }) => {
      const db = createTestDatabase();
      await db.execute("UPDATE app_settings SET rounding_mode = ?", [rounding]);
      await db.execute(
        "INSERT INTO companies (display_name, created_at, updated_at) VALUES ('制作事務所', datetime('now'), datetime('now'))",
      );
      const { lastInsertId: clientId } = await db.execute(
        "INSERT INTO clients (name, created_at, updated_at) VALUES ('検証商事', datetime('now'), datetime('now'))",
      );
      const { lastInsertId: draftId } = await db.execute(
        "INSERT INTO documents (document_type, client_id, created_at, updated_at) VALUES ('estimate', ?, datetime('now'), datetime('now'))",
        [clientId],
      );
      await db.execute(
        "INSERT INTO document_lines (document_id, sort_order, name, quantity, unit_price_yen, tax_category) VALUES (?, 0, '制作費', 1, ?, 'taxable_10')",
        [draftId, original],
      );

      renderEditor(db, `/estimates/${draftId}`);

      const price = await screen.findByRole("textbox", { name: "単価" });
      expect(price).toHaveValue(String(original));
      if (edited !== null) fireEvent.change(price, { target: { value: String(edited) } });
      fireEvent.click(screen.getByRole("button", { name: "発行する" }));
      const dialog = within(screen.getByRole("alertdialog"));
      expect(dialog.getByText(new RegExp(displayTotal))).toBeInTheDocument();
      fireEvent.click(dialog.getByRole("button", { name: "発行する" }));

      expect(await screen.findByRole("heading", { name: "発行後の書類" })).toBeInTheDocument();
      expect(await getDocument(db, draftId)).toMatchObject({
        totalYen: total,
        status: "issued",
        lines: [{ unitPriceYen: edited ?? original }],
      });
    },
  );

  it("未保存の入力を維持し、編集中に登録したお客様を宛先にしてプレビューできる", async () => {
    const db = createTestDatabase();
    await db.execute(
      "INSERT INTO companies (display_name, created_at, updated_at) VALUES ('制作事務所', datetime('now'), datetime('now'))",
    );
    const router = renderEditor(db, "/estimates/new");

    const item = await screen.findByRole("textbox", { name: "品目名" });
    const price = screen.getByRole("textbox", { name: "単価" });
    fireEvent.change(item, { target: { value: "制作費" } });
    fireEvent.change(price, { target: { value: "１２，０００" } });
    fireEvent.click(screen.getByRole("link", { name: "見積書一覧" }));
    const dialog = within(screen.getByRole("alertdialog"));
    fireEvent.click(dialog.getByRole("button", { name: "編集を続ける" }));
    expect(router.state.location.pathname).toBe("/estimates/new");

    fireEvent.click(screen.getByRole("button", { name: "新しいお客様を登録" }));
    fireEvent.change(screen.getByRole("textbox", { name: "お客様の名前・会社名" }), {
      target: { value: "青空商店" },
    });
    fireEvent.click(screen.getByRole("button", { name: "登録して宛先にする" }));
    await screen.findByRole("option", { name: "青空商店", selected: true });
    expect(item).toHaveValue("制作費");
    expect(price).toHaveValue("１２，０００");
    fireEvent.click(screen.getByRole("button", { name: "PDFの見た目を確認" }));

    await screen.findByRole("heading", { name: "下書きプレビュー" });
    const documentId = Number(router.state.location.pathname.split("/")[2]);
    expect(await getDocument(db, documentId)).toMatchObject({
      status: "draft",
      totalYen: 13200,
      lines: [{ name: "制作費", unitPriceYen: 12000 }],
    });
  });
});
