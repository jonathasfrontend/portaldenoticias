import paywall from 'models/paywall.js';

const analysis = {
  parent_id: null,
  kind: 'analysis',
  status: 'published',
  owner_id: 'owner-1',
  body: 'a\n\nb\n\nc\n\nd\n\ne',
};
const anonymous = { id: undefined, features: [] };

test('analysis publicado é premium; draft, news e comentário não são', () => {
  expect(paywall.isPremiumContent(analysis)).toBe(true);
  expect(paywall.isPremiumContent({ ...analysis, status: 'draft' })).toBe(false);
  expect(paywall.isPremiumContent({ ...analysis, kind: 'news' })).toBe(false);
  expect(paywall.isPremiumContent({ ...analysis, parent_id: 'parent' })).toBe(false);
});

test('trunca para 3 blocos e preserva texto curto', () => {
  expect(paywall.truncateBody(analysis.body)).toBe('a\n\nb\n\nc');
  expect(paywall.truncateBody('a\n\nb')).toBe('a\n\nb');
  expect(paywall.truncateBody(null)).toBeNull();
});

test('acesso completo para dono, review:content e assinante', () => {
  expect(paywall.hasFullAccess({ id: 'owner-1', features: [] }, analysis, {})).toBe(true);
  expect(paywall.hasFullAccess({ id: 'other', features: ['review:content'] }, analysis, {})).toBe(true);
  expect(paywall.hasFullAccess({ id: 'other', features: [] }, analysis, { hasActiveEntitlement: true })).toBe(true);
  expect(paywall.hasFullAccess(anonymous, analysis, {})).toBe(false);
});
