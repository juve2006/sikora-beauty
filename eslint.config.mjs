import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // Agent skills are vendored as they ship; their examples are not this project's code. Nor are the
  // scripts the developer scripts write to .ai/runtime for a browser tab (tests parse them), nor
  // Jig's own scripts, which `jig upgrade` replaces with its bundled build.
  globalIgnores([
    '.next/**',
    'next-env.d.ts',
    'src/payload-types.ts',
    'src/migrations/**',
    '.claude/skills/**',
    '.agents/skills/**',
    '.ai/runtime/**',
    '.ai/scripts/**',
  ]),
])
