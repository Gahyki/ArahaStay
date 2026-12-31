import type { Metadata } from "next";
import { requireAdminOrNotFound } from "@/lib/admin-access/require";

// Staff pages: never indexed, and refused (404) unless the admin guard allows the request. Pages and actions check again.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  await requireAdminOrNotFound();
  return children;
}
