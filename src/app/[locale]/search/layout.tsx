import { ClientMessages } from "@/i18n/ClientMessages";

export default function Layout({ children }: LayoutProps<"/[locale]/search">) {
  return <ClientMessages areas={["search"]}>{children}</ClientMessages>;
}
