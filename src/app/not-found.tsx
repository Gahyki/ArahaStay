import common from "../../messages/ja/common.json";

// Only for paths outside every locale (the proxy sends all other pages to /<locale>/...), so in the default language.
export default function RootNotFound() {
  return (
    <html lang="ja">
      <body
        style={{ fontFamily: "system-ui, sans-serif", padding: "3rem 1.5rem", color: "#1d2b2f", background: "#fbf8f3" }}
      >
        <h1>{common.notFound.title}</h1>
        <p>{common.notFound.body}</p>
        <p>
          <a href="/" style={{ color: "#0a5c59" }}>
            {common.notFound.back}
          </a>
        </p>
      </body>
    </html>
  );
}
