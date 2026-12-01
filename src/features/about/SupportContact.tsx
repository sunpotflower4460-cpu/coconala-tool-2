export interface SupportContactProps {
  email: string;
  url: string;
}

/** 窓口が未設定の間も、画面に仮の値や「未定」を出さない。 */
export function SupportContact({ email, url }: SupportContactProps) {
  if (!email && !url) {
    return <p>App Storeの製品ページにある「Appサポート」からご連絡ください。</p>;
  }
  return (
    <>
      {email && (
        <p>
          メール: <span className="selectable">{email}</span>
        </p>
      )}
      {url && (
        <p>
          サポートページ: <span className="selectable">{url}</span>
        </p>
      )}
    </>
  );
}
