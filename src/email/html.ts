import { Fragment, isValidElement, type ReactNode } from "react";

// Next runs Server Actions, route handlers and after() work in its React Server Components layer, where
// react-dom/server is not available. Emails are static markup, so this renders the React elements of the
// templates to HTML itself: host elements, fragments and function components without hooks, every text and
// attribute escaped. A test checks it gives exactly what react-dom/server's renderToStaticMarkup gives.

const VOID = new Set(["area", "base", "br", "col", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const NAMES: Record<string, string> = { className: "class", htmlFor: "for" };
const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

const hyphenate = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

function styleText(style: unknown): string {
  if (typeof style !== "object" || style === null) throw new TypeError("style must be an object");
  return Object.entries(style)
    .map(([name, value]) => {
      if (typeof value !== "string") throw new TypeError(`style ${name} must be a string`);
      return `${hyphenate(name)}:${value}`;
    })
    .join(";");
}

function attributes(props: Record<string, unknown>): string {
  let out = "";
  for (const [name, value] of Object.entries(props)) {
    if (name === "children" || name === "key" || value === undefined || value === null || value === false) continue;
    // Raw markup props would bypass the escaping, so emails never take them.
    if (name.startsWith("dangerously")) throw new TypeError("raw HTML is not allowed in emails");
    const attribute = NAMES[name] ?? name;
    if (!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(attribute)) throw new TypeError(`unsupported attribute ${name}`);
    const text = name === "style" ? styleText(value) : String(value);
    out += ` ${attribute}="${escapeHtml(text)}"`;
  }
  return out;
}

export function renderHtml(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number" || typeof node === "bigint") return escapeHtml(String(node));
  if (Array.isArray(node)) return node.map(renderHtml).join("");
  if (!isValidElement(node)) throw new TypeError("unsupported node in an email");
  const { type } = node;
  const props = node.props as Record<string, unknown>;
  if (type === Fragment) return renderHtml(props.children as ReactNode);
  if (typeof type === "function") return renderHtml((type as (props: unknown) => ReactNode)(props));
  if (typeof type !== "string") throw new TypeError("unsupported element in an email");
  const open = `<${type}${attributes(props)}>`;
  if (VOID.has(type)) return `${open.slice(0, -1)}/>`;
  return `${open}${renderHtml(props.children as ReactNode)}</${type}>`;
}
