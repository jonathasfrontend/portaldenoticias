import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';

import ContentList from 'pages/interface/components/ContentList';

const mocks = vi.hoisted(() => ({ abTitlePercent: 0 }));

vi.mock('next/router', () => ({
  useRouter: () => ({ asPath: '/' }),
}));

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

function buildItems(count, prefix = 'item') {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}-${index + 1}`,
    title: `Título ${prefix} ${index + 1}`,
    owner_username: 'autor',
    slug: `${prefix}-${index + 1}`,
    published_at: new Date().toISOString(),
    tabcoins: 1,
    tabcoins_credit: 1,
    tabcoins_debit: 0,
    children_deep_count: 0,
  }));
}

function buildAd(id) {
  return {
    id,
    title: `Patrocinado ${id}`,
    owner_username: `anunciante-${id}`,
    slug: `anuncio-${id}`,
    source_url: `https://example.com/${id}`,
    type: 'ad',
  };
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

  it('com 10 conteúdos e 2 anúncios mostra anúncio após 5º e 10º item sem exceder a lista', () => {
    const { container } = render(
      <ContentList contentList={buildItems(10)} ads={[buildAd('a1'), buildAd('a2')]} paginationBasePath="/recentes" />,
    );

    const adLinks = Array.from(container.querySelectorAll('a[href^="https://example.com/"]'));
    const itemLinks = Array.from(container.querySelectorAll('a[href^="/autor/item-"]'));

    expect(adLinks).toHaveLength(2);
    expect(itemLinks).toHaveLength(10);
    expect(container.textContent).toContain('Patrocinado a1');
    expect(container.textContent).toContain('Patrocinado a2');

    const listItems = Array.from(container.querySelectorAll('ol > li'));
    const texts = listItems.map((li) => li.textContent);
    const idx5 = texts.findIndex((t) => t.includes('Título item 5'));
    const idxA1 = texts.findIndex((t) => t.includes('Patrocinado a1'));
    const idx10 = texts.findIndex((t) => t.includes('Título item 10'));
    const idxA2 = texts.findIndex((t) => t.includes('Patrocinado a2'));
    expect(idx5).toBeGreaterThan(-1);
    expect(idxA1).toBeGreaterThan(idx5);
    expect(idxA2).toBeGreaterThan(idx10);
  });

  it('com adFrequency={2} e 4 itens posiciona anúncios nas posições 2 e 4', () => {
    const { container } = render(
      <ContentList
        contentList={buildItems(4)}
        ads={[buildAd('p2'), buildAd('p4'), buildAd('p6')]}
        adFrequency={2}
        paginationBasePath="/recentes"
      />,
    );

    const adLinks = Array.from(container.querySelectorAll('a[href^="https://example.com/"]')).map((a) => a.textContent);
    expect(adLinks.join('|')).toContain('Patrocinado p2');
    expect(adLinks.join('|')).toContain('Patrocinado p4');
    expect(adLinks.join('|')).not.toContain('Patrocinado p6');
    expect(container.querySelectorAll('aside')).toHaveLength(2);
  });

  it('com lista vazia mostra empty state e não renderiza paginação', () => {
    render(
      <ContentList
        contentList={[]}
        pagination={{ currentPage: 1, nextPage: 2, previousPage: null, perPage: 30 }}
        paginationBasePath="/pagina"
      />,
    );

    expect(screen.getByText('Nenhum conteúdo encontrado')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: /paginação/i })).toBeNull();
  });

  it('com paginação e lista renderiza nav Paginação e mantém link do título', () => {
    render(
      <ContentList
        contentList={buildList()}
        pagination={{ currentPage: 2, nextPage: 3, previousPage: 1, perPage: 30 }}
        paginationBasePath="/pagina"
      />,
    );

    expect(screen.getByRole('navigation', { name: /paginação/i })).toBeTruthy();
    const titleLink = screen.getByRole('link', { name: 'Título controle' });
    expect(titleLink.getAttribute('href')).toBe('/autor/materia');
  });
});
