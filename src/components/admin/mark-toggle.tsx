'use client';

import { CheckboxInput } from '@payloadcms/ui';
import { useState } from 'react';

// Switches the preview only: the storefront always shows a product's photo with the mark.
const MarkToggle = ({ file, marked }: { file: string; marked: string }) => {
  const [withMark, setWithMark] = useState(true);
  return (
    <div className="mark-preview">
      <CheckboxInput
        id="mark-preview"
        label="Знак на фото"
        checked={withMark}
        onToggle={(event) => setWithMark(event.target.checked)}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- next/image would spend Vercel Hobby's image optimizations on an admin preview */}
      <img
        className="mark-preview__photo"
        src={withMark ? marked : file}
        alt={withMark ? 'Фото, як його бачить покупець' : 'Фото, як у файлі'}
      />
      <p className="mark-preview__note">
        Знак додається на сайті автоматично і лише на фото товару; у файлі його
        немає.
      </p>
    </div>
  );
};

export default MarkToggle;
