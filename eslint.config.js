import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

// APIs whose results are not guaranteed identical across JS engines, or that
// read wall-clock time / ambient randomness. Forbidden in deterministic code.
const nondeterministicMath = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'pow', 'exp', 'expm1', 'log', 'log2', 'log10', 'log1p', 'cbrt', 'hypot', 'sinh', 'cosh', 'tanh', 'random'].map(
  (property) => ({ object: 'Math', property, message: 'Not deterministic across engines. Use src/sim/dmath.ts or the seeded RNG.' }),
);

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'e2e/results/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/sim/**/*.ts', 'src/net/**/*.ts', 'src/persist/**/*.ts'],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-properties': ['error', ...nondeterministicMath, { object: 'Date', property: 'now', message: 'Simulation time comes from ticks only.' }, { object: 'performance', property: 'now', message: 'Simulation time comes from ticks only.' }],
      'no-restricted-globals': ['error', 'window', 'document', 'navigator', 'localStorage', 'fetch', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'performance', 'Date', 'crypto', 'WebSocket', 'XMLHttpRequest'],
      'no-restricted-syntax': ['error', { selector: "NewExpression[callee.name='Date']", message: 'Simulation time comes from ticks only.' }],
    },
  },
  {
    files: ['src/persist/storage.ts'],
    rules: { 'no-restricted-globals': 'off' },
  },
);
