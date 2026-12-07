import database from 'infra/database.js';
import validator from 'models/validator.js';

async function findAllByContentId(contentId) {
  const cleanValues = validator({ content_id: contentId }, { content_id: 'required' });

  const query = {
    text: `
      SELECT
        corrections.id,
        corrections.content_id,
        corrections.owner_id,
        corrections.text,
        corrections.created_at,
        users.username as owner_username
      FROM
        corrections
      INNER JOIN
        users ON corrections.owner_id = users.id
      WHERE
        corrections.content_id = $1
      ORDER BY
        corrections.created_at ASC,
        corrections.id ASC
      ;`,
    values: [cleanValues.content_id],
  };

  const results = await database.query(query);
  return results.rows;
}

async function create(contentId, ownerId, postedCorrection) {
  const cleanValues = validator(
    {
      content_id: contentId,
      owner_id: ownerId,
      text: postedCorrection?.text,
    },
    {
      content_id: 'required',
      owner_id: 'required',
      text: 'required',
    },
  );

  const query = {
    text: `
      INSERT INTO corrections
        (content_id, owner_id, text)
      VALUES
        ($1, $2, $3)
      RETURNING
        id,
        content_id,
        owner_id,
        text,
        created_at
      ;`,
    values: [cleanValues.content_id, cleanValues.owner_id, cleanValues.text],
  };

  const results = await database.query(query);
  return results.rows[0];
}

export default Object.freeze({
  findAllByContentId,
  create,
});
