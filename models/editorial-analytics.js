import { NotFoundError } from 'errors';
import database from 'infra/database.js';
import logger from 'infra/logger.js';
import section from 'models/section.js';
import umami from 'models/umami.js';
import user from 'models/user.js';
import validator from 'models/validator.js';

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const MAX_SERIES_CONTENTS = 10;

// Métricas editoriais agregadas: nenhuma linha contém identidade de leitor —
// só a soma de views por matéria, por dia e por filtro (editoria/autor).
// O Umami é a fonte; se ele estiver indisponível o painel degrada em vez de
// derrubar a página (`available: false`).
async function findEditorialMetrics(postedValues = {}) {
  const cleanValues = validator(postedValues, {
    section: 'optional',
    author: 'optional',
    range: 'optional',
  });

  const range = cleanValues.range ?? 7;
  const endAt = Date.now();
  const startAt = endAt - range * DAY_IN_MS;

  const sectionFound = cleanValues.section ? await section.findOneBySlug(cleanValues.section) : null;
  const authorFound = cleanValues.author ? await findUserOrNull(cleanValues.author) : null;

  if ((cleanValues.section && !sectionFound) || (cleanValues.author && !authorFound)) {
    return emptyResponse({ range, section: cleanValues.section, author: cleanValues.author });
  }

  const contentsResult = await database.query({
    text: `
      SELECT
        contents.id,
        contents.slug,
        contents.title,
        contents.published_at,
        contents.section_id,
        users.username as owner_username
      FROM
        contents
      INNER JOIN
        users ON users.id = contents.owner_id
      WHERE
        contents.parent_id IS NULL
        AND contents.status = 'published'
        AND contents.type IN ('content', 'news')
        AND contents.published_at >= $1
        AND ($2::uuid IS NULL OR contents.section_id = $2)
        AND ($3::uuid IS NULL OR contents.owner_id = $3)
      ORDER BY
        contents.published_at DESC
      LIMIT 100
      ;`,
    values: [new Date(startAt), sectionFound?.id ?? null, authorFound?.id ?? null],
  });

  const contents = contentsResult.rows.map((row) => ({
    ...row,
    path: `/${row.owner_username}/${row.slug}`,
  }));

  if (!contents.length) {
    return emptyResponse({ range, section: cleanValues.section, author: cleanValues.author }, { available: true });
  }

  let metrics = null;
  let series = null;

  try {
    metrics = await umami.getMetrics({ startAt, endAt, type: 'path', limit: 1000 });
  } catch (error) {
    logger.error({ message: error.message, errorLocationCode: error.errorLocationCode });
  }

  if (!metrics) {
    return emptyResponse({ range, section: cleanValues.section, author: cleanValues.author }, { available: false });
  }

  const viewsByPath = new Map(metrics.map((metric) => [metric.x, metric.y]));

  const totals = contents
    .map((content) => ({
      id: content.id,
      title: content.title,
      slug: content.slug,
      owner_username: content.owner_username,
      published_at: content.published_at,
      path: content.path,
      views: viewsByPath.get(content.path) ?? 0,
    }))
    .sort((a, b) => b.views - a.views);

  try {
    series = await buildSeries(totals.slice(0, MAX_SERIES_CONTENTS), { startAt, endAt, range });
  } catch (error) {
    logger.error({ message: error.message, errorLocationCode: error.errorLocationCode });
    return {
      available: false,
      range,
      filters: { section: cleanValues.section ?? null, author: cleanValues.author ?? null },
      totals,
      series: [],
      contents: totals,
    };
  }

  return {
    available: true,
    range,
    filters: { section: cleanValues.section ?? null, author: cleanValues.author ?? null },
    totals: totals.slice(0, MAX_SERIES_CONTENTS),
    series,
    contents: totals,
  };
}

async function buildSeries(contents, { startAt, endAt, range }) {
  const pageviewsPerContent = await Promise.all(
    contents.map((content) => umami.getPageviews({ startAt, endAt, unit: 'day', url: content.path })),
  );

  const seriesByDate = new Map();

  for (const pageviews of pageviewsPerContent) {
    for (const point of pageviews) {
      seriesByDate.set(point.x, (seriesByDate.get(point.x) ?? 0) + point.y);
    }
  }

  const series = [];

  for (let day = 0; day < range; day++) {
    const date = new Date(startAt + day * DAY_IN_MS).toISOString().slice(0, 10);
    series.push({ date, views: seriesByDate.get(date) ?? 0 });
  }

  return series;
}

async function findUserOrNull(username) {
  try {
    return await user.findOneByUsername(username);
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    return null;
  }
}

function emptyResponse(filters, options = {}) {
  return {
    available: options.available ?? true,
    range: filters.range,
    filters: { section: filters.section ?? null, author: filters.author ?? null },
    totals: [],
    series: [],
    contents: [],
  };
}

export default Object.freeze({
  findEditorialMetrics,
});
