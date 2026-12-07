import defineConfig from '@tabnews/config/vitest';
import { config } from 'dotenv';
import { defaultExclude } from 'vitest/config';

config();

export default defineConfig({
  test: {
    server: { deps: { inline: ['@tabnews/ui'] } },
    setupFiles: ['tests/setup.js'],
    workspace: [
      {
        extends: true,
        test: {
          name: 'integration',
          isolate: false,
          include: ['**/integration/**/*.{test,spec}.{js,ts}'],
        },
      },
      {
        extends: true,
        test: {
          name: 'unit',
          isolate: false,
          exclude: ['**/integration/**', '**/interface/**', ...defaultExclude],
        },
      },
      {
        // O projeto `ui` mantém o isolamento padrão (`isolate: true`): com o
        // registry de módulos compartilhado, o `vi.mock` de um arquivo vaza
        // para os seguintes e o `screen` do Testing Library fica preso ao
        // jsdom anterior — ConsentBanner, SectionNav e Pagination quebravam
        // só quando rodavam junto de outro arquivo.
        extends: true,
        test: {
          name: 'ui',
          environment: 'jsdom',
          include: ['**/interface/**/*.{test,spec}.{js,ts}'],
        },
      },
    ],
  },
});
