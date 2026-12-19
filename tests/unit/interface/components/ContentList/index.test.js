import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';

import ContentList from 'pages/interface/components/ContentList';

const mocks = vi.hoisted(() => ({ abTitlePercent: 0 }));

vi.mock('swr', () => ({
  default: (key) =>
    key === '/api/v1/configuration'
      ? { data: { body: { ab_title_percent: mocks.abTitlePercent } } }
      : { data: undefined },
}));

function buildList() {
  return [
    {
      id: 'c1',
      title: 'Título controle',
      variant: 'Título variante B',
      owner_username: 'autor',
      slug: 'materia',
      published_at: new Date().toISOString(),
      tabcoins: 3,
      tabcoins_credit: 3,
      tabcoins_debit: 0,
      children_deep_count: 0,
    },
  ];
}

describe('ContentList — título A/B derivado', () => {
  afterEach(() => {
    mocks.abTitlePercent = 0;
  });

  // Em '/pagina' sem `pagination` (ex.: render de estado inicial), o guard de
  // fim de relevantes não pode estourar ao ler `nextPage`.
  it('sem paginação em /pagina não quebra e mostra o aviso de fim dos relevantes', () => {
    render(<ContentList contentList={buildList()} paginationBasePath="/pagina" />);

    expect(screen.getByText('Fim dos conteúdos relevantes mais atuais')).toBeTruthy();
  });
  it('com percent 0 renderiza o título controle imediatamente (zero troca)', () => {
    render(<ContentList contentList={buildList()} paginationBasePath="/recentes" />);

    expect(screen.getByText('Título controle')).toBeTruthy();
  });

  it('com percent 100 o título variante está no primeiro render (SSR, PERF-006)', () => {
    mocks.abTitlePercent = 100;

    // Primeiro paint: o HTML inicial já traz o título derivado, sem troca em
    // dois passos (o `render` do Testing Library roda efeitos dentro de `act`
    // e esconderia a troca tardia do `useEffect`).
    const html = renderToString(<ContentList contentList={buildList()} paginationBasePath="/recentes" />);

    expect(html).toContain('Título variante B');
  });

  it('com percent 100 o cliente também termina com o título variante', () => {
    mocks.abTitlePercent = 100;

    render(<ContentList contentList={buildList()} paginationBasePath="/recentes" />);

    expect(screen.getByText('Título variante B')).toBeTruthy();
  });
});
