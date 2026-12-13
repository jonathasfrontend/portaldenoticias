import authorization from 'models/authorization.js';

describe('can(user, feature, resource)', () => {
  const userWithReview = {
    id: '11111111-1111-1111-1111-111111111111',
    features: ['review:content'],
  };

  const userWithoutReview = {
    id: '22222222-2222-2222-2222-222222222222',
    features: ['create:content'],
  };

  const ownResource = { owner_id: userWithoutReview.id };
  const othersResource = { owner_id: '33333333-3333-3333-3333-333333333333' };

  test('usuário com a feature e recurso de terceiro → true', () => {
    expect(authorization.can(userWithReview, 'review:content', othersResource)).toBe(true);
  });

  test('dono do recurso sem a feature → true', () => {
    expect(authorization.can(userWithoutReview, 'review:content', ownResource)).toBe(true);
  });

  test('sem a feature e recurso de terceiro → false', () => {
    expect(authorization.can(userWithoutReview, 'review:content', othersResource)).toBe(false);
  });

  test('com a feature e sem recurso → true (regressão do gate atual)', () => {
    expect(authorization.can(userWithReview, 'review:content')).toBe(true);
  });

  test('sem a feature e sem recurso → false', () => {
    expect(authorization.can(userWithoutReview, 'review:content')).toBe(false);
  });
});

describe('filterOutput paywall', () => {
  // IDs em UUID v4: o validator exige GUID válido quando o campo está presente.
  const publishedAnalysis = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    owner_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    parent_id: null,
    kind: 'analysis',
    status: 'published',
    body: 'p1\n\np2\n\np3\n\np4',
  };

  test('anônimo recebe preview e is_premium', () => {
    const result = authorization.filterOutput({ id: undefined, features: [] }, 'read:content', publishedAnalysis);
    expect(result.body).toBe('p1\n\np2\n\np3');
    expect(result.is_premium).toBe(true);
  });

  test('dono e assinante recebem o texto completo', () => {
    const owner = authorization.filterOutput(
      { id: publishedAnalysis.owner_id, features: [] },
      'read:content',
      publishedAnalysis,
    );
    expect(owner.body).toBe(publishedAnalysis.body);
    expect(owner.is_premium).toBeUndefined();

    const subscriber = authorization.filterOutput({ id: 'sub', features: [] }, 'read:content', publishedAnalysis, {
      hasActiveEntitlement: true,
    });
    expect(subscriber.body).toBe(publishedAnalysis.body);
  });

  test('lista trunca cada analysis sem afetar notícia', () => {
    const list = authorization.filterOutput({ id: undefined, features: [] }, 'read:content:list', [
      publishedAnalysis,
      { ...publishedAnalysis, id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', kind: 'news' },
    ]);
    expect(list[0].is_premium).toBe(true);
    expect(list[1].body).toBe(publishedAnalysis.body);
    expect(list[1].is_premium).toBeUndefined();
  });
});
