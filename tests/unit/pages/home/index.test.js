// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';

import Home from 'pages/index.public.js';

let capturedMetadata;

vi.mock('@/TabNewsUI', () => {
  function DefaultLayout({ metadata, children, containerWidth }) {
    capturedMetadata = { ...metadata, containerWidth };
    return <div data-testid="layout">{children}</div>;
  }
  function Box({ as: Component = 'div', children, ...props }) {
    return <Component {...props}>{children}</Component>;
  }
  function HeroCard({ title, href }) {
    return href ? <a href={href}>{title}</a> : <div>{title}</div>;
  }
  function ContentList({ contentList = [], emptyStateProps }) {
    if (!contentList.length && emptyStateProps?.title) {
      return <p>{emptyStateProps.title}</p>;
    }
    return (
      <ul>
        {contentList.map((item) => (
          <li key={item.id}>
            <a href={`/${item.owner_username}/${item.slug}`}>{item.title}</a>
          </li>
        ))}
      </ul>
    );
  }
  function AdBanner({ ad }) {
    return ad ? <aside aria-label={`Publicidade ${ad.owner_username}`}>Publicidade</aside> : null;
  }

  return { AdBanner, Box, ContentList, DefaultLayout, HeroCard };
});

function buildContent(overrides = {}) {
  return {
    id: 'c1',
    owner_username: 'autor',
    slug: 'materia',
    title: 'Matéria de teste',
    tabcoins: 1,
    tabcoins_credit: 1,
    tabcoins_debit: 0,
    children_deep_count: 0,
    published_at: new Date().toISOString(),
    ...overrides,
  };
}

describe('Home', () => {
  it('define metadata própria da capa', () => {
    capturedMetadata = null;

    render(<Home heroContent={null} highlights={[]} ranking={[]} />);

    expect(capturedMetadata).not.toBeNull();
    expect(capturedMetadata.title).toBeTruthy();
    expect(capturedMetadata.description).toBeTruthy();
    expect(capturedMetadata.canonical).toBe('/');
    expect(capturedMetadata.image_alt).toBe('TabNews');
  });

  it('renderiza hero, destaques e seção Últimas sem nova chamada de rede', () => {
    capturedMetadata = null;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      throw new Error('network should not be called');
    });

    try {
      render(
        <Home
          heroContent={buildContent({ id: 'hero-1', slug: 'hero', title: 'Manchete hero' })}
          highlights={[
            {
              slot_key: 'highlight_1',
              content: buildContent({ id: 'h1', slug: 'destaque-1', title: 'Destaque normal' }),
            },
            {
              slot_key: 'ad_1',
              content: buildContent({ id: 'ad-1', owner_username: 'patro', slug: 'ad-1', title: 'Anúncio' }),
            },
          ]}
          ranking={[buildContent({ id: 'r1', slug: 'ranking-1', title: 'Ranking 1' })]}
        />,
      );

      expect(screen.getByRole('link', { name: 'Manchete hero' }).getAttribute('href')).toBe('/autor/hero');
      expect(screen.getByRole('heading', { name: /Últimas/i })).toBeTruthy();
      expect(screen.getByText('Destaque normal')).toBeTruthy();
      expect(screen.getByText('Publicidade')).toBeTruthy();
      expect(screen.getByText('Ranking 1')).toBeTruthy();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
