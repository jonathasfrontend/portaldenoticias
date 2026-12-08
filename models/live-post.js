import database from 'infra/database.js';
import validator from 'models/validator.js';

async function findAllByContentId(contentId, options = {}) {
  const cleanValues = validator({ content_id: contentId }, { content_id: 'required' });

  const query = {
    text: `
      SELECT
        id,
        content_id,
        body,
        created_at
      FROM
        live_posts
      WHERE
        content_id = $1
      ORDER BY
        created_at DESC,
        id DESC
      ;`,
    values: [cleanValues.content_id],
  };

  const results = await database.query(query, options);
  return results.rows;
}

async function create(contentId, postedLivePost, options = {}) {
  const cleanValues = validator(
    {
      content_id: contentId,
      body: postedLivePost?.body,
    },
    {
      content_id: 'required',
      body: 'required',
    },
  );

  const query = {
    text: `
      INSERT INTO live_posts
        (content_id, body)
      VALUES
        ($1, $2)
      RETURNING
        id,
        content_id,
        body,
        created_at
      ;`,
    values: [cleanValues.content_id, cleanValues.body],
  };

  const results = await database.query(query, options);
  return results.rows[0];
}

export default Object.freeze({
  findAllByContentId,
  create,
});
