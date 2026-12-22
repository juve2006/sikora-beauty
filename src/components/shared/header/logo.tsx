import { cn } from 'cn';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { wordmark } from '@/lib/wordmark';

// The header's keeps it one line with its buttons at 360 px, and no taller than they need it.
const sizes = {
  sm: 'w-22 sm:w-30',
  md: 'w-45',
};

type Props = {
  size?: keyof typeof sizes;
  className?: string;
};

// The wordmark (src/lib/wordmark.ts) in the text colour of wherever it stands.
const Logo = ({ size = 'md', className }: Props) => {
  const t = useTranslations('Logo');

  return (
    <Link
      href="/"
      aria-label={t('name')}
      className={cn(
        'inline-flex rounded-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        className,
      )}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${wordmark.width} ${wordmark.height}`}
        width={wordmark.width}
        height={wordmark.height}
        fill="currentColor"
        aria-hidden="true"
        className={cn('h-auto', sizes[size])}
      >
        <path d={wordmark.path} />
      </svg>
    </Link>
  );
};

export default Logo;
