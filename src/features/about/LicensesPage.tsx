import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeading } from "@/components/layout/PageHeading";

export function LicensesPage() {
  const [text, setText] = useState("読み込み中…");

  useEffect(() => {
    let active = true;
    fetch("/third-party-licenses.txt")
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.text();
      })
      .then(
        (value) => active && setText(value),
        () => active && setText("ライセンス情報を読み込めませんでした。"),
      );
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="page">
      <Link className="text-link editor-breadcrumb" to="/about">
        <ArrowLeft aria-hidden="true" />
        アプリ情報へ
      </Link>
      <PageHeading title="オープンソースライセンス" />
      <section className="surface panel">
        <pre className="license-text">{text}</pre>
      </section>
    </div>
  );
}
