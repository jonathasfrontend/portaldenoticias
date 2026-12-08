import database from 'infra/database.js';
import pagination from 'models/pagination.js';
import section from 'models/section.js';
import validator from 'models/validator.js';
import queries from 'queries/searchQueries';

const DEFAULT_PER_PAGE = 30;

async function search(values = {}) {
  const cleanValues = validator(values, {
    q: 'optional',
    section: 'optional',
    page: 'optional',
    per_page: 'optional',
  });

  const q = cleanValues.q?.trim();

  if (!q) {
    return {
      rows: [],
      pagination: pagination.get({ total_rows: 0, page: cleanValues.page, per_page: cleanValues.per_page }),
    };
  }

  let sectionId = null;

  if (cleanValues.section) {
    const sectionFound = await section.findOneBySlug(cleanValues.section);

    if (!sectionFound) {
      return {
        rows: [],
        pagination: pagination.get({ total_rows: 0, page: cleanValues.page, per_page: cleanValues.per_page }),
      };
    }

    sectionId = sectionFound.id;
  }

  const offset = (cleanValues.page - 1) * cleanValues.per_page;

  const query = {
    text: queries.searchContent,
    values: [q, sectionId, cleanValues.per_page, offset],
  };

  const results = await database.query(query);
  const rows = results.rows;

  return {
    rows,
    pagination: pagination.get({
      total_rows: rows[0]?.total_rows ?? 0,
      page: cleanValues.page,
      per_page: cleanValues.per_page,
    }),
  };
}

const defaultPerPage = DEFAULT_PER_PAGE;

export default Object.freeze({
  search,
  defaultPerPage,
});
