import { EDITORIAL_STATUS_TRANSITIONS } from 'constants/content-status.js';
import editorial from 'models/editorial.js';

const author = (id = 'autor-1') => ({ id, features: ['create:content:news'] });
const editor = (id = 'editor-1') => ({ id, features: ['create:content:news', 'review:content'] });
const publisher = (id = 'pub-1') => ({ id, features: ['create:content:news', 'review:content', 'publish:content'] });

describe('models/editorial — validateStatusTransition', () => {
  const oldContent = { status: 'in_review', owner_id: 'autor-1' };

  it('aceita cada transição declarada para a redação', () => {
    for (const [from, targets] of Object.entries(EDITORIAL_STATUS_TRANSITIONS)) {
      for (const to of targets) {
        expect(() =>
          editorial.validateStatusTransition(
            { status: from, owner_id: 'autor-1' },
            { status: to, type: 'news' },
            publisher(),
          ),
        ).not.toThrow();
      }
    }
  });

  it('rejeita transição fora do mapa com 422', () => {
    expect(() =>
      editorial.validateStatusTransition(
        { status: 'draft', owner_id: 'autor-1' },
        { status: 'scheduled', type: 'news' },
        editor(),
      ),
    ).toThrow(expect.objectContaining({ statusCode: 422 }));

    expect(() =>
      editorial.validateStatusTransition(
        { status: 'draft', owner_id: 'autor-1' },
        { status: 'published', type: 'news' },
        author(),
      ),
    ).toThrow(expect.objectContaining({ statusCode: 422 }));
  });

  it('autor só move draft→in_review; editor aprova in_review→published/scheduled', () => {
    expect(() =>
      editorial.validateStatusTransition(
        { status: 'draft', owner_id: 'autor-1' },
        { status: 'in_review', type: 'news' },
        author(),
      ),
    ).not.toThrow();

    expect(() =>
      editorial.validateStatusTransition(oldContent, { status: 'published', type: 'news' }, editor()),
    ).not.toThrow();

    expect(() =>
      editorial.validateStatusTransition(oldContent, { status: 'published', type: 'news' }, author()),
    ).toThrow(expect.objectContaining({ statusCode: 422 }));
  });

  it('fluxo comunitário (type content) e same-status não passam pelo workflow', () => {
    expect(() =>
      editorial.validateStatusTransition(oldContent, { status: 'published', type: 'content' }, author()),
    ).not.toThrow();

    expect(() =>
      editorial.validateStatusTransition(oldContent, { status: 'in_review', type: 'news' }, author()),
    ).not.toThrow();
  });

  it('deleted e usuário sem vínculo editorial mantêm fluxo atual', () => {
    expect(() =>
      editorial.validateStatusTransition(
        { status: 'published', owner_id: 'x' },
        { status: 'deleted', type: 'news' },
        null,
      ),
    ).not.toThrow();

    expect(() =>
      editorial.validateStatusTransition(
        { status: 'draft', owner_id: 'x' },
        { status: 'published', type: 'news' },
        { id: 'sem-vinculo', features: [] },
      ),
    ).not.toThrow();
  });
});
