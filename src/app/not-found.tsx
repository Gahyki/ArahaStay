// Only for paths outside every locale (the proxy sends all other pages to /<locale>/...).
export default function RootNotFound() {
  return (
    <html lang="en">
      <body
        style={{ fontFamily: "system-ui, sans-serif", padding: "3rem 1.5rem", color: "#1d2b2f", background: "#fbf8f3" }}
      >
        <h1>Page not found</h1>
        <p>
          <a href="/" style={{ color: "#0a5c59" }}>
            Araha Stay
          </a>
        </p>
      </body>
    </html>
  );
}
