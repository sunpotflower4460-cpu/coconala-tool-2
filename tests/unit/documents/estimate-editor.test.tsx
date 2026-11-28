import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { getDocument } from "@/application/queries/get-document.query";
import { EstimateEditorPage } from "@/features/estimates/EstimateEditorPage";
import { DatabaseContext } from "@/infrastructure/database/use-database";
import { createTestDatabase } from "@/lib/test-utils/sqlite";

describe("EstimateEditorPage", () => {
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

      render(
        <DatabaseContext.Provider value={{ status: "ready", db }}>
          <MemoryRouter initialEntries={[`/estimates/${draftId}`]}>
            <Routes>
              <Route path="/estimates/:id" element={<EstimateEditorPage />} />
              <Route path="/documents/:id" element={<h1>発行後の書類</h1>} />
            </Routes>
          </MemoryRouter>
        </DatabaseContext.Provider>,
      );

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
});
