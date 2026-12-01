import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AboutPage } from "@/features/about/AboutPage";
import { PrivacyPolicyPage } from "@/features/about/PrivacyPolicyPage";
import { SupportContact } from "@/features/about/SupportContact";

vi.mock("@tauri-apps/api/app", () => ({ getVersion: () => Promise.resolve("1.0.0") }));

describe("iPhone版のアプリ情報", () => {
  it("バージョンとプライバシーポリシーへの導線を表示する", async () => {
    render(
      <MemoryRouter>
        <AboutPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("バージョン: 1.0.0")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "プライバシーポリシー" })).toHaveAttribute(
      "href",
      "/privacy",
    );
  });

  it("プライバシーポリシーをアプリ内で読める", () => {
    render(
      <MemoryRouter>
        <PrivacyPolicyPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "プライバシーポリシー" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "アプリ内購入" })).toBeInTheDocument();
  });

  it("窓口が未設定でも仮の値を出さず、App Storeの窓口を案内する", () => {
    render(<SupportContact email="" url="" />);
    expect(screen.getByText(/App Storeの製品ページ/)).toBeInTheDocument();
    expect(screen.queryByText(/未定|PENDING|未記入/)).not.toBeInTheDocument();
  });

  it("設定した窓口を表示する", () => {
    render(<SupportContact email="support@example.com" url="https://example.com" />);
    expect(screen.getByText("support@example.com")).toBeInTheDocument();
    expect(screen.getByText("https://example.com")).toBeInTheDocument();
  });
});
