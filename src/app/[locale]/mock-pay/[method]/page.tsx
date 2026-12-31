import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MobileBottomBar } from "@/components/ui/MobileBottomBar";
import { Price } from "@/components/ui/Price";
import {
  isMockLocale,
  MockProviderActions,
  MockProviderPage,
  mockStrings,
  readMockSession,
} from "@/payments/mock-provider";

// Mounts the stand-in payment provider page from src/payments; it never moves money.

export async function generateMetadata({ params }: PageProps<"/[locale]/mock-pay/[method]">): Promise<Metadata> {
  const { locale, method } = await params;
  const titles = isMockLocale(locale) ? mockStrings[locale].title : null;
  const title = titles && method in titles ? titles[method as keyof typeof titles] : undefined;
  return { title, robots: { index: false, follow: false } };
}

export default async function MockPayPage({ params, searchParams }: PageProps<"/[locale]/mock-pay/[method]">) {
  const { locale, method } = await params;
  const session = readMockSession(method, await searchParams);
  if (!session || !isMockLocale(locale)) notFound();
  return (
    <>
      <MockProviderPage
        locale={locale}
        session={session}
        amount={<Price amount={session.amount} currency={session.currency} unit="total" size="lg" />}
      />
      <MobileBottomBar>
        <MockProviderActions locale={locale} session={session} className="flex-1" />
      </MobileBottomBar>
    </>
  );
}
