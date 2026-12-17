import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      'backend/src/generated/**',
      'backend/prisma/migrations/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  // Backend: Node, fronteiras entre módulos e proibição de SQL inseguro.
  {
    files: ['backend/**/*.ts'],
    languageOptions: { globals: globals.node },
    rules: {
      'no-restricted-properties': [
        'error',
        { property: '$queryRawUnsafe', message: 'Use $queryRaw com tagged template.' },
        { property: '$executeRawUnsafe', message: 'Use $executeRaw com tagged template.' },
      ],
      // Um módulo só importa outro pelo index.ts público (ADR-001).
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex:
                '^(\\.\\./\\.\\./[^./][^/]*|\\./modules/[^/]+)/(domain|application|infrastructure|http)/',
              message: 'Importe outro módulo apenas pelo index.ts dele.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['backend/tests/**/*.ts', 'backend/**/*.test.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  // Scripts de manutenção: Node e saída no terminal.
  {
    files: ['scripts/**/*.mjs', 'e2e/**/*.mjs'],
    languageOptions: { globals: globals.node },
    rules: { 'no-console': 'off' },
  },
  // Frontend: navegador e regras de hooks.
  {
    files: ['frontend/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        {
          allowConstantExport: true,
          // Hooks de contexto e variantes ficam junto do componente de propósito.
          allowExportNames: [
            'useAuth',
            'useTheme',
            'buttonVariants',
            'badgeVariants',
            'toast',
            'createQueryClient',
          ],
        },
      ],
    },
  },
  {
    files: ['frontend/src/app/router.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
);
