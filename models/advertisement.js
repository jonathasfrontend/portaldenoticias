import database from 'infra/database';
import validator from 'models/validator.js';

async function getRandom(limit, options = {}) {
  const { ignoreId, ownerId, tryOtherOwners } = options;

  const cleanValues = validator(
    { limit, ignore_id: ignoreId, owner_id: ownerId },
    {
      limit: 'optional',
      ignore_id: 'optional',
      owner_id: 'optional',
    },
  );

  const values = [cleanValues.limit ?? limit];
  const conditions = ["c.type = 'ad'", "c.status = 'published'"];

  if (cleanValues.owner_id) {
    values.push(cleanValues.owner_id);
    conditions.push(`c.owner_id = $${values.length}`);
  }

  if (cleanValues.ignore_id) {
    values.push(cleanValues.ignore_id);
    conditions.push(`c.id != $${values.length}`);
  }

  const query = {
    text: `
      SELECT
        c.id,
        c.slug,
        c.title,
        c.source_url,
        u.username as owner_username,
        'markdown' as ad_type
      FROM contents c
      INNER JOIN users u ON c.owner_id = u.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY RANDOM()
      LIMIT $1;
    `,
    values,
  };

  const results = await database.query(query);

  if (!results.rows.length && cleanValues.owner_id && tryOtherOwners) {
    return getRandom(limit, { ignoreId });
  }

  return results.rows;
}

export default Object.freeze({
  getRandom,
});
