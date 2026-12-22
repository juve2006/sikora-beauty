import { cn } from 'cn';
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';

// A block's link to everything it shows a part of, with an arrow, as the client's mockup has it.
const AllLink = ({
  href,
  label,
  className,
}: {
  href: string;
  label: ReactNode;
  className?: string;
}) => (
  <Link
    href={href}
    className={cn(
      'flex shrink-0 items-center gap-2 rounded-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50',
      className,
    )}
  >
    {label}
    <ArrowRight className="size-4" aria-hidden />
  </Link>
);

export default AllLink;
