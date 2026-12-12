import { ValidationError } from 'errors';
import database from 'infra/database.js';
import content from 'models/content.js';
import validator from 'models/validator.js';

const CONTENT_FIELDS = `
  contents.id,
  contents.owner_id,
  contents.parent_id,
  contents.section_id,
  contents.slug,
  contents.title,
  contents.status,
  contents.type,
  contents.kind,
  contents.hero_image_url,
  contents.hero_image_alt,
  contents.caption,
  contents.credit,
  contents.subtitle,
  contents.summary,
  contents.source_url,
  contents.is_breaking,
  contents.editorial_priority,
  contents.created_at,
  contents.updated_at,
  contents.published_at,
  contents.deleted_at,
  users.username as owner_username
`;

async function findAll() {
  const query = {
    text: `
      SELECT
        home_slots.slot_key,
        home_slots.position,
        home_slots.expires_at,
        ${CONTENT_FIELDS}
      FROM
        home_slots
      INNER JOIN
        contents ON contents.id = home_slots.content_id
      INNER JOIN
        users ON users.id = contents.owner_id
      WHERE
        contents.status IN ('published', 'corrected')
        AND (home_slots.expires_at IS NULL OR home_slots.expires_at > now())
      ORDER BY
        home_slots.position ASC,
        home_slots.slot_key ASC
      ;`,
  };

  const results = await database.query(query);

  return results.rows.map((row) => ({
    slot_key: row.slot_key,
    position: row.position,
    expires_at: row.expires_at,
    content: extractContent(row),
  }));
}

async function findBreaking() {
  const query = {
    text: `
      SELECT
        ${CONTENT_FIELDS}
      FROM
        contents
      INNER JOIN
        users ON users.id = contents.owner_id
      WHERE
        contents.is_breaking = true
        AND contents.status IN ('published', 'corrected')
        AND contents.type <> 'ad'
      ORDER BY
        contents.published_at DESC
      LIMIT 5
      ;`,
  };

  const results = await database.query(query);
  return results.rows;
}

async function set(postedSlot, options = {}) {
  const cleanValues = validator(postedSlot, {
    slot_key: 'required',
    content_id: 'required',
    position: 'optional',
    expires_at: 'optional',
  });

  const contentFound = await content.findOne({
    where: {
      id: cleanValues.content_id,
      status: ['published', 'corrected'],
    },
  });

  if (!contentFound) {
    throw new ValidationError({
      message: `O conteúdo informado para o slot não está publicado.`,
      action: `Publique o conteúdo antes de fixá-lo na capa.`,
      stack: new Error().stack,
      errorLocationCode: 'MODEL:HOME_SLOT:SET:CONTENT_NOT_PUBLISHED',
      statusCode: 422,
      key: 'content_id',
    });
  }

  const isAdSlot = cleanValues.slot_key.startsWith('ad_');
  const isAdContent = contentFound.type === 'ad';

  if (isAdSlot !== isAdContent) {
    throw new ValidationError({
      message: isAdSlot
        ? `O slot "${cleanValues.slot_key}" é um espaço publicitário e só aceita conteúdo do tipo "ad".`
        : `O slot "${cleanValues.slot_key}" é um espaço editorial e não aceita conteúdo do tipo "ad".`,
      action: isAdSlot ? `Use um conteúdo do tipo "ad".` : `Use um conteúdo editorial ("content" ou "news").`,
      stack: new Error().stack,
      errorLocationCode: 'MODEL:HOME_SLOT:SET:SLOT_CONTENT_TYPE_MISMATCH',
      statusCode: 422,
      key: 'content_id',
    });
  }

  const query = {
    text: `
      INSERT INTO home_slots
        (slot_key, content_id, position, expires_at)
      VALUES
        ($1, $2, $3, $4)
      ON CONFLICT
        (slot_key)
      DO UPDATE SET
        content_id = EXCLUDED.content_id,
        position = EXCLUDED.position,
        expires_at = EXCLUDED.expires_at,
        updated_at = (now() at time zone 'utc')
      RETURNING
        slot_key,
        content_id,
        position,
        expires_at,
        updated_at
      ;`,
    values: [cleanValues.slot_key, cleanValues.content_id, cleanValues.position ?? 0, cleanValues.expires_at ?? null],
  };

  const results = await database.query(query, options);
  return results.rows[0];
}

async function remove(slotKey, options = {}) {
  const cleanValues = validator({ slot_key: slotKey }, { slot_key: 'required' });

  const query = {
    text: `
      DELETE FROM home_slots
      WHERE
        slot_key = $1
      RETURNING
        slot_key
      ;`,
    values: [cleanValues.slot_key],
  };

  const results = await database.query(query, options);
  return results.rows[0];
}

function extractContent(row) {
  const contentObject = {};

  for (const [key, value] of Object.entries(row)) {
    if (!['slot_key', 'position', 'expires_at'].includes(key)) {
      contentObject[key] = value;
    }
  }

  return contentObject;
}

export default Object.freeze({
  findAll,
  findBreaking,
  set,
  remove,
});
