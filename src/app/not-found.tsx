import common from "../../messages/ja/common.json";
import { PAGE_COLORS } from "./page-colors";

// Only for paths outside every locale (the proxy sends all other pages to /<locale>/...), so in the default language.
export default function RootNotFound() {
  return (
    <html lang="ja">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          padding: "3rem 1.5rem",
          color: PAGE_COLORS.text,
          background: PAGE_COLORS.background,
        }}
      >
        <h1>{common.notFound.title}</h1>
        <p>{common.notFound.body}</p>
        <p>
          <a href="/" style={{ color: PAGE_COLORS.link }}>
            {common.notFound.back}
          </a>
        </p>
      </body>
    </html>
  );
}
