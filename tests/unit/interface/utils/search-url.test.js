import buildSearchUrl from 'pages/interface/utils/search-url';

describe('buildSearchUrl', () => {
  it('monta URL com seção e página', () => {
    expect(buildSearchUrl('juros altos', { section: 'economia', page: 2 })).toBe(
      '/busca?q=juros+altos&section=economia&page=2',
    );
  });

  it('omite seção e página quando ausentes', () => {
    expect(buildSearchUrl('juros')).toBe('/busca?q=juros');
  });

  it('retorna /busca para termo vazio', () => {
    expect(buildSearchUrl('')).toBe('/busca');
    expect(buildSearchUrl('   ')).toBe('/busca');
  });
});
