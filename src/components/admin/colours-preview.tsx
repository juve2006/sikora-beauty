'use client';

import { useFormFields } from '@payloadcms/ui';
import type { CSSProperties } from 'react';
import {
  HEX_COLOUR,
  illegible,
  palette,
  type Tokens,
  withStoreColours,
} from '@/lib/palette';

// Under «Кольори сайту»: what the colours being picked make of the storefront — the strip, the header, a page
// with text, a card, a button, a shelf and the highlight, by day and at night — before they are saved, mixed
// by the same palette() the site uses, with what would be hard to read. The save refuses those anyway.
const asColour = (value: unknown) => {
  const colour = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return HEX_COLOUR.test(colour) ? colour : null;
};

const box: CSSProperties = {
  flex: '1 1 16rem',
  borderRadius: 'var(--style-radius-m)',
  overflow: 'hidden',
  border: '1px solid var(--theme-elevation-150)',
};

const Sample = ({
  title,
  tokens,
  strip,
  header,
}: {
  title: string;
  tokens: Tokens;
  strip: Tokens;
  header: Tokens;
}) => (
  <div style={box}>
    <div
      style={{
        background: strip.background,
        color: strip.foreground,
        padding: '6px 12px',
        fontSize: 12,
      }}
    >
      Безкоштовна доставка від 3500 грн
    </div>
    <div
      style={{
        background: header.background,
        color: header.foreground,
        padding: '12px',
      }}
    >
      Шапка й підвал
    </div>
    <div
      style={{
        background: tokens.background,
        color: tokens.foreground,
        padding: 12,
      }}
    >
      <strong>{title}</strong>
      <p style={{ color: tokens['muted-foreground'], margin: '4px 0 12px' }}>
        Другорядний текст
      </p>
      <div
        style={{
          background: tokens.card,
          color: tokens['card-foreground'],
          border: `1px solid ${tokens.border}`,
          borderRadius: 8,
          padding: 12,
        }}
      >
        <p style={{ margin: '0 0 8px' }}>Картка товару</p>
        <span
          style={{
            display: 'inline-block',
            background: tokens.primary,
            color: tokens['primary-foreground'],
            borderRadius: 8,
            padding: '6px 14px',
          }}
        >
          У кошик
        </span>
      </div>
    </div>
    <div
      style={{
        background: tokens.shelf,
        color: tokens['shelf-foreground'],
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 12,
      }}
    >
      Полиця
      <span
        style={{
          background: tokens.highlight,
          color: tokens['highlight-foreground'],
          borderRadius: 8,
          padding: '6px 14px',
        }}
      >
        Акцент
      </span>
    </div>
  </div>
);

const ColoursPreview = () => {
  const saved = useFormFields(([fields]) => ({
    primary: asColour(fields.primary?.value),
    background: asColour(fields.background?.value),
    shelf: asColour(fields.shelf?.value),
    highlight: asColour(fields.highlight?.value),
  }));
  const colours = palette(withStoreColours(saved));
  const problems = illegible(colours);

  return (
    <div className="field-type">
      <h4>Як це виглядатиме</h4>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--base)' }}>
        <Sample
          title="Світла тема"
          tokens={colours.light}
          strip={colours.topBar}
          header={colours.mainGround}
        />
        <Sample
          title="Темна тема"
          tokens={{ ...colours.light, ...colours.dark }}
          strip={colours.topBar}
          header={colours.mainGround}
        />
      </div>
      {problems.length ? (
        <ul role="status" style={{ color: 'var(--theme-error-500)' }}>
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};

export default ColoursPreview;
