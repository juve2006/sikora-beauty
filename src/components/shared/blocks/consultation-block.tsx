import { useTranslations } from 'next-intl';
import Paragraphs from './paragraphs';
import type { BlockOf } from '@/types';
import ConsultationDialog from '@/components/shared/consultation/consultation-dialog';
import { Button } from '@/components/ui/button';

// An invitation to ask the cosmetologist, with the header's dialog: big words on the shelf's colour
// from one edge of the window to the other.
const ConsultationBlock = ({ block }: { block: BlockOf<'consultation'> }) => {
  const t = useTranslations('Consultation');
  return (
    <section
      data-slot="consultation"
      className="-mx-4 bleed-shelf bg-shelf px-4 py-12 text-foreground [--foreground:var(--shelf-foreground)] [--muted-foreground:var(--shelf-foreground)] sm:-mx-6 sm:px-6 lg:-mx-16 lg:px-16 lg:py-18"
    >
      <h2 className="max-w-225 font-heading text-[clamp(2.25rem,4.6vw,4.125rem)] leading-none font-medium tracking-tighter text-balance wrap-break-word">
        {block.title}
      </h2>
      <div className="mt-8.5 flex flex-wrap items-center justify-between gap-x-12 gap-y-5.5">
        {block.text && (
          <Paragraphs text={block.text} className="max-w-lg text-lg" />
        )}
        <ConsultationDialog>
          <Button size="lg" className="rounded-full">
            {t('open')}
          </Button>
        </ConsultationDialog>
      </div>
    </section>
  );
};

export default ConsultationBlock;
