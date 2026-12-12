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
