import type { Locale } from "@/i18n/routing";
import type { EmailView, Row } from "./view";

// Email clients ignore stylesheets and classes, so every style is inline and the layout is tables.

const LATIN = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial";
const FONTS: Record<Locale, string> = {
  en: `${LATIN}, sans-serif`,
  ja: `${LATIN}, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', Meiryo, 'Noto Sans JP', sans-serif`,
  "zh-CN": `${LATIN}, 'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', sans-serif`,
  "zh-TW": `${LATIN}, 'PingFang TC', 'Microsoft JhengHei', 'Noto Sans TC', sans-serif`,
  ko: `${LATIN}, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif`,
};

const color = { ink: "#1d2b2f", muted: "#4b5b60", lagoon: "#0e716d", sand: "#fbf8f3", line: "#e9dac1" };

function Heading({ children }: { children: string }) {
  return <h2 style={{ margin: "28px 0 8px", fontSize: "17px", color: color.lagoon }}>{children}</h2>;
}

function Rows({ rows, strongLast = false }: { rows: Row[]; strongLast?: boolean }) {
  return (
    <table role="presentation" width="100%" cellPadding="0" cellSpacing="0" style={{ borderCollapse: "collapse" }}>
      <tbody>
        {rows.map((row, index) => {
          const strong = strongLast && index === rows.length - 1;
          const cell = {
            padding: "8px 0",
            borderTop: `1px solid ${color.line}`,
            verticalAlign: "top",
            fontWeight: strong ? "700" : "400",
          };
          return (
            <tr key={row.label}>
              <td
                style={{ ...cell, paddingRight: "16px", whiteSpace: "nowrap", color: strong ? color.ink : color.muted }}
              >
                {row.label}
              </td>
              <td style={{ ...cell, textAlign: "right", whiteSpace: "pre-line" }}>{row.value}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function BookingEmail({ view }: { view: EmailView }) {
  const lineHeight = view.locale === "en" ? "1.5" : "1.75";
  return (
    <html lang={view.locale}>
      {/* biome-ignore lint/style/noHeadElement: an email document, not a Next.js page */}
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{view.subject}</title>
      </head>
      <body style={{ margin: "0", padding: "0", backgroundColor: color.sand }}>
        <table role="presentation" width="100%" cellPadding="0" cellSpacing="0" style={{ backgroundColor: color.sand }}>
          <tbody>
            <tr>
              <td align="center" style={{ padding: "24px 12px" }}>
                <table
                  role="presentation"
                  width="100%"
                  cellPadding="0"
                  cellSpacing="0"
                  style={{
                    maxWidth: "600px",
                    backgroundColor: "#ffffff",
                    borderRadius: "16px",
                    color: color.ink,
                    fontFamily: FONTS[view.locale],
                    fontSize: "15px",
                    lineHeight,
                    ...(view.locale === "ko" ? { wordBreak: "keep-all" } : {}),
                  }}
                >
                  <tbody>
                    <tr>
                      <td style={{ padding: "28px 28px 32px" }}>
                        <p style={{ margin: "0 0 20px", fontWeight: "700", color: color.lagoon }}>{view.brand}</p>
                        <h1 style={{ margin: "0 0 16px", fontSize: "24px", lineHeight: "1.3" }}>{view.heading}</h1>
                        <p style={{ margin: "0 0 8px" }}>{view.greeting}</p>
                        <p style={{ margin: "0" }}>{view.intro}</p>
                        <div style={{ height: "16px" }} />
                        <Rows rows={view.details} />
                        {view.money && (
                          <>
                            <Heading>{view.money.heading}</Heading>
                            <Rows rows={view.money.rows} strongLast />
                            <p style={{ margin: "8px 0 0", color: color.muted, fontSize: "13px" }}>{view.money.note}</p>
                          </>
                        )}
                        <Heading>{view.price.heading}</Heading>
                        <Rows rows={[...view.price.lines, view.price.total]} strongLast />
                        <Heading>{view.policy.heading}</Heading>
                        {view.policy.state && (
                          <p style={{ margin: "0 0 8px", fontWeight: "700" }}>{view.policy.state}</p>
                        )}
                        <p style={{ margin: "0 0 4px", color: color.muted, fontSize: "13px" }}>{view.policy.note}</p>
                        <p style={{ margin: "0", whiteSpace: "pre-line" }}>{view.policy.text}</p>
                        {view.closing.map((text) => (
                          <p key={text} style={{ margin: "20px 0 0", color: color.muted, fontSize: "13px" }}>
                            {text}
                          </p>
                        ))}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  );
}

export function bookingEmailText(view: EmailView): string {
  const rows = (items: Row[]) => items.map((row) => `${row.label}${view.colon}${row.value}`);
  return [
    view.heading,
    "",
    view.greeting,
    "",
    view.intro,
    "",
    ...rows(view.details),
    ...(view.money ? ["", view.money.heading, ...rows(view.money.rows), view.money.note] : []),
    "",
    view.price.heading,
    ...rows([...view.price.lines, view.price.total]),
    "",
    view.policy.heading,
    ...(view.policy.state ? [view.policy.state] : []),
    view.policy.note,
    view.policy.text,
    "",
    ...view.closing,
    "",
  ].join("\n");
}
