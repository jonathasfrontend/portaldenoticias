import database from 'infra/database.js';
import validator from 'models/validator.js';

async function create(contentId, editorId, bodySnapshot, options = {}) {
  const cleanValues = validator(
    {
      content_id: contentId,
      owner_id: editorId,
      body: bodySnapshot,
    },
    {
      content_id: 'required',
      owner_id: 'required',
      body: 'required',
    },
  );

  const query = {
    text: `
      INSERT INTO revisions
        (content_id, body_snapshot, editor_id)
      VALUES
        ($1, $2, $3)
      RETURNING
        id,
        content_id,
        body_snapshot,
        editor_id,
        created_at
      ;`,
    values: [cleanValues.content_id, cleanValues.body, cleanValues.owner_id],
  };

  const results = await database.query(query, options);
  return results.rows[0];
}

async function findAllByContentId(contentId, options = {}) {
  const cleanValues = validator({ content_id: contentId }, { content_id: 'required' });

  const query = {
    text: `
      SELECT
        revisions.id,
        revisions.content_id,
        revisions.body_snapshot,
        revisions.editor_id,
        revisions.created_at,
        users.username as editor_username
      FROM
        revisions
      INNER JOIN
        users ON users.id = revisions.editor_id
      WHERE
        revisions.content_id = $1
      ORDER BY
        revisions.created_at DESC,
        revisions.id DESC
      ;`,
    values: [cleanValues.content_id],
  };

  const results = await database.query(query, options);
  return results.rows;
}

export default Object.freeze({
  create,
  findAllByContentId,
});
