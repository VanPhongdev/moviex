import ts from 'typescript-eslint'

export default [
  { ignores: ['**/dist/**', '**/coverage/**', '**/generated/**'] },
  ...ts.configs.recommended,
  { rules: { 'no-debugger': 'error', 'no-constant-condition': 'error' } },
]
