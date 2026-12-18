const defaultConfig = require('@tabnews/config/eslint');

const defaultSettings = defaultConfig.find((entry) => entry.settings).settings;

const config = [
  ...defaultConfig,
  {
    settings: {
      ...defaultSettings,
      'import/resolver': {
        ...defaultSettings['import/resolver'],
        typescript: {
          ...defaultSettings['import/resolver'].typescript,
          project: ['jsconfig.json'],
        },
      },
    },
  },
  {
    ignores: ['next-env.d.ts'],
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          ignoreRestSiblings: true,
          args: 'after-used',
          caughtErrors: 'none',
        },
      ],
    },
  },
];

module.exports = config;
