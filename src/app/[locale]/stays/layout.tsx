import { ClientMessages } from "@/i18n/ClientMessages";

export default function Layout({ children }: LayoutProps<"/[locale]/stays">) {
  return <ClientMessages areas={["search", "stays"]}>{children}</ClientMessages>;
}
