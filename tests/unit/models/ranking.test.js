import ranking from 'models/ranking.js';

const HOUR = 3_600_000;

function content({ status = 'published', tabcoins = 10, publishedAt = new Date() }) {
  return { status, tabcoins, published_at: publishedAt.toISOString() };
}

describe('models/ranking — getContentScore', () => {
  it('não publicado → -10', () => {
    expect(ranking.getContentScore(content({ status: 'draft' }))).toBe(-10);
    expect(ranking.getContentScore(content({ status: 'deleted' }))).toBe(-10);
  });

  it('publicado dentro do boost inicial (10 min) tem score maior que fora', () => {
    const recent = ranking.getContentScore(content({ publishedAt: new Date(Date.now() - 5 * 60_000) }));
    const older = ranking.getContentScore(content({ publishedAt: new Date(Date.now() - 2 * HOUR) }));

    expect(recent).toBeGreaterThan(older);
  });

  it('gravidade: mais idade, menos score', () => {
    const oneHour = ranking.getContentScore(content({ publishedAt: new Date(Date.now() - 1 * HOUR) }));
    const sixHours = ranking.getContentScore(content({ publishedAt: new Date(Date.now() - 6 * HOUR) }));

    expect(oneHour).toBeGreaterThan(sixHours);
  });

  it('rankContentListByRelevance ordena por score desc e injeta score', () => {
    const input = [
      content({ tabcoins: 5, publishedAt: new Date(Date.now() - 6 * HOUR) }),
      content({ tabcoins: 50, publishedAt: new Date(Date.now() - 30 * 60_000) }),
      content({ tabcoins: 10, publishedAt: new Date(Date.now() - 1 * HOUR) }),
    ];
    const originalSnapshot = input.map((item) => ({ ...item }));

    const ranked = ranking.rankContentListByRelevance(input);

    expect(ranked[0].tabcoins).toBe(50);
    expect(ranked.every((item) => typeof item.score === 'number')).toBe(true);
    // Lista original não é mutada
    expect(ranked).not.toBe(input);
    expect(input).toStrictEqual(originalSnapshot);
  });
});
