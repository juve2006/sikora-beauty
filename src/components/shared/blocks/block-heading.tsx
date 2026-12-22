import type { ReactNode } from 'react';
import AllLink from './all-link';

// A block's heading row: its title, and on the right the link to everything it shows a part of, when
// it shows only a part.
const BlockHeading = ({
  title,
  href,
  label,
}: {
  title: string;
  href?: string;
  label?: ReactNode;
}) => (
  <div className="flex items-baseline justify-between gap-4">
    <h2 className="font-heading text-3xl font-medium tracking-tighter lg:text-5xl">
      {title}
    </h2>
    {href && <AllLink href={href} label={label} />}
  </div>
);

export default BlockHeading;
