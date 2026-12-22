'use client';

import { DefaultCell } from '@payloadcms/ui';
import type { DefaultCellComponentProps, NumberFieldClient } from 'payload';
import { formatHryvnias } from '@/lib/utils';

// The products list shows hryvnias too: its column is labelled «Ціна, грн». Payload's own cell keeps
// the link to the product when the column comes first; its «<без …>» for an empty one, which most
// products have for the discount, is a dash here.
const PriceCell = (props: DefaultCellComponentProps<NumberFieldClient>) => (
  <DefaultCell
    {...props}
    cellData={
      typeof props.cellData === 'number' ? formatHryvnias(props.cellData) : '—'
    }
  />
);

export default PriceCell;
