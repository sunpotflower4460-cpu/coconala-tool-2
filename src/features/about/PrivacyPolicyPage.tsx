import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeading } from "@/components/layout/PageHeading";
import policy from "@/config/privacy-policy.json";
import storeInfo from "@/config/store-info.json";

export function PrivacyPolicyPage() {
  return (
    <div className="page">
      <Link className="text-link editor-breadcrumb" to="/about">
        <ArrowLeft aria-hidden="true" />
        アプリ情報へ
      </Link>
      <PageHeading title={policy.title} />
      <section className="surface panel about-text">
        <p>{policy.intro}</p>
        {policy.sections.map((section) => (
          <div key={section.heading}>
            <h2>{section.heading}</h2>
            {section.body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        ))}
        {storeInfo.sellerName && <p>提供者: {storeInfo.sellerName}</p>}
        {storeInfo.privacyPolicyDate && <p>制定日: {storeInfo.privacyPolicyDate}</p>}
      </section>
    </div>
  );
}
