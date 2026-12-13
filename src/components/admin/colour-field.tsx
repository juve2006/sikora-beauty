'use client';

import { Button, TextInput, useField } from '@payloadcms/ui';
import { mergeFieldStyles } from '@payloadcms/ui/shared';
import type { TextFieldClientComponent } from 'payload';
import type { ChangeEvent } from 'react';
import { HEX_COLOUR } from '@/lib/palette';

// A colour of «Кольори сайту»: picked with the browser's colour picker or typed as #rrggbb. Empty is
// the store's own colour, which the placeholder shows and the button brings back.
const ColourField: TextFieldClientComponent = ({ field, path, readOnly }) => {
  const { value, setValue, showError, disabled } = useField<string | null>({
    path,
  });
  const store =
    typeof field.admin?.placeholder === 'string'
      ? field.admin.placeholder
      : '#000000';
  const locked = readOnly || disabled;
  const typed = value?.trim().toLowerCase();
  const label = typeof field.label === 'string' ? field.label : 'Колір';

  return (
    <div style={mergeFieldStyles(field)}>
      <TextInput
        path={path}
        label={field.label}
        description={field.admin?.description}
        placeholder={store}
        readOnly={locked}
        showError={showError}
        value={value ?? ''}
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          setValue(event.target.value || null)
        }
        AfterInput={
          <span
            style={{
              display: 'flex',
              gap: 'var(--base)',
              alignItems: 'center',
              marginTop: 'calc(var(--base) / 2)',
            }}
          >
            <input
              type="color"
              aria-label={`${label}: вибрати`}
              value={typed && HEX_COLOUR.test(typed) ? typed : store}
              disabled={locked}
              // Payload stretches every input of a field; the picker is a swatch.
              style={{
                flex: 'none',
                width: '3rem',
                height: '2rem',
                padding: 0,
                border: 0,
                background: 'none',
                cursor: locked ? 'default' : 'pointer',
              }}
              onChange={(event) => setValue(event.target.value)}
            />
            {value && !locked ? (
              <Button
                buttonStyle="secondary"
                size="small"
                margin={false}
                onClick={() => setValue(null)}
              >
                Повернути колір магазину
              </Button>
            ) : null}
          </span>
        }
      />
    </div>
  );
};

export default ColourField;
