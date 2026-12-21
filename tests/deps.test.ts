import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Another version than Next takes puts a second libvips in the process (RULES.md).
it('installs one copy of sharp, ours and Next’s', () => {
  const { packages } = JSON.parse(
    readFileSync('package-lock.json', 'utf8'),
  ) as { packages: Record<string, unknown> };
  expect(
    Object.keys(packages).filter((path) =>
      /(^|\/)node_modules\/sharp$/.test(path),
    ),
  ).toEqual(['node_modules/sharp']);
});
