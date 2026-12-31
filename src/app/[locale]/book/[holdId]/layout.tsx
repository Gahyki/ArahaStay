import { ClientMessages } from "@/i18n/ClientMessages";

export default function Layout({ children }: LayoutProps<"/[locale]/book/[holdId]">) {
  return <ClientMessages areas={["booking"]}>{children}</ClientMessages>;
}
