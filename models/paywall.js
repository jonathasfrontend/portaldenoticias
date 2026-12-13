const PREVIEW_PARAGRAPHS = 3;

const PREMIUM_STATUSES = ['published', 'corrected'];

function isPremiumContent(content) {
  return !content.parent_id && content.kind === 'analysis' && PREMIUM_STATUSES.includes(content.status);
}

function truncateBody(body, paragraphs = PREVIEW_PARAGRAPHS) {
  if (body === null) {
    return null;
  }

  return body
    .split(/\n{2,}/)
    .slice(0, paragraphs)
    .join('\n\n');
}

function hasFullAccess(user, content, options = {}) {
  return (
    user.id === content.owner_id || user.features?.includes('review:content') || Boolean(options.hasActiveEntitlement)
  );
}

export default Object.freeze({
  PREVIEW_PARAGRAPHS,
  isPremiumContent,
  truncateBody,
  hasFullAccess,
});
