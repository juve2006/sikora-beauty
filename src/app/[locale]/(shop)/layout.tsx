import { hasLocale } from 'next-intl';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import BackToTop from '@/components/shared/back-to-top';
import SiteFooter from '@/components/shared/footer';
import SiteHeader from '@/components/shared/header';
import { routing } from '@/i18n/routing';
import { getSiteColoursCss } from '@/lib/actions/site-colours.actions';

type Props = {
  children: ReactNode;
  params: Promise<{ locale: string }>;
};

// Every storefront page between one header and one footer. A client navigation keeps them, with the
// open menu and the admin link's answer. The owner's colours (task site-colours) come with them, so a
// save in the admin reaches every page by the same revalidation as the menu.
const ShopLayout = async ({ children, params }: Props) => {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const colours = await getSiteColoursCss();

  return (
    <div className="flex min-h-dvh flex-col">
      {colours && <style>{colours}</style>}
      <SiteHeader locale={locale} />
      {children}
      <SiteFooter locale={locale} />
      <BackToTop />
    </div>
  );
};

export default ShopLayout;
