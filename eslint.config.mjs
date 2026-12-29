import neostandard from 'neostandard'

export default [
  ...neostandard({
    ts: true,
    ignores: ['main.js']
  }),
  {
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    },
    rules: {
      '@typescript-eslint/explicit-function-return-type': ['error', { allowExpressions: true }],
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/prefer-nullish-coalescing': 'error',
      '@typescript-eslint/strict-boolean-expressions': ['error', {
        allowString: false,
        allowNumber: false,
        allowNullableObject: false
      }],
      // Notices are shown by constructing them: `new Notice('...')`.
      'no-new': 'off',
      'no-void': ['error', { allowAsStatement: true }]
    }
  }
]
