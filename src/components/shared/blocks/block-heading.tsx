import type { ReactNode } from 'react';
import AllLink from './all-link';

// A block's heading row: its title, and on the right the link to everything it shows a part of;
// `children`, a block's own controls, stand before that link.
const BlockHeading = ({
  title,
  href,
  label,
  children,
}: {
  title: string;
  href: string;
  label: ReactNode;
  children?: ReactNode;
}) => (
  <div className="flex items-baseline justify-between gap-4">
    <h2 className="font-heading text-3xl tracking-tight lg:text-5xl">
      {title}
    </h2>
    <div className="flex shrink-0 items-center gap-4 sm:gap-6">
      {children}
      <AllLink href={href} label={label} />
    </div>
  </div>
);

export default BlockHeading;
