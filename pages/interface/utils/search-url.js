export default function buildSearchUrl(query, { section, page } = {}) {
  const params = new URLSearchParams();
  const trimmed = (query ?? '').trim();

  if (!trimmed) return '/busca';

  params.set('q', trimmed);
  if (section) params.set('section', section);
  if (page && Number(page) > 1) params.set('page', String(page));

  return `/busca?${params.toString()}`;
}
