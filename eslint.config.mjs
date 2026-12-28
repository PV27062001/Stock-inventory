import { dirname } from 'path';
import { fileURLToPath } from 'url';
import { FlatCompat } from '@eslint/eslintrc';

// Next's recommended rules (React, hooks, accessibility basics, Next pitfalls) plus TypeScript.
// Run with `npm run lint`.
const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const eslintConfig = [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    ignores: ['.next/**', 'node_modules/**', 'android/**', 'out/**', 'public/**', 'deploy/**', 'test-results/**', 'playwright-report/**', 'next-env.d.ts'],
  },
];

export default eslintConfig;
