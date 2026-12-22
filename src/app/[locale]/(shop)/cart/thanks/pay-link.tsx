'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { readAgainOnBack } from '@/lib/to-mono';

type Props = {
  url: string;
  // The page's first button, or beside «Refresh».
  leading: boolean;
};

// To monobank's page, to go on with an invoice still open.
const PayLink = ({ url, leading }: Props) => {
  const t = useTranslations('Checkout');
  return (
    <Button asChild variant={leading ? 'default' : 'outline'}>
      <a href={url} onClick={readAgainOnBack}>
        {t('cardContinue')}
      </a>
    </Button>
  );
};

export default PayLink;
