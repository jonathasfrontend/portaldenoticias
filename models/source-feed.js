import database from 'infra/database.js';
import validator from 'models/validator.js';

// Fase 3, Item 3 — cadastro de fontes externas. A `license` é obrigatória na
// fonte: sem ela nada pode ser buscado ou inserido (relatório §7, direitos
// autorais). Gestão hoje via SQL/seed; endpoint de administração fica para
// quando houver UI de curadoria.
function validateCreateInput(input) {
  return validator(input, {
    url: 'required',
    license: 'required',
  });
}

async function create(postedSourceFeed, options = {}) {
  const cleanValues = validateCreateInput(postedSourceFeed);

  const query = {
    text: `
      INSERT INTO
        source_feeds (url, license)
      VALUES
        ($1, $2)
      ON CONFLICT (url) DO UPDATE SET
        license = EXCLUDED.license
      RETURNING
        *
      ;`,
    values: [cleanValues.url, cleanValues.license],
  };

  const results = await database.query(query, options);
  return results.rows[0];
}

async function findAll(options = {}) {
  const results = await database.query(
    {
      text: `
        SELECT
          *
        FROM
          source_feeds
        ORDER BY
          url ASC
        ;`,
    },
    options,
  );

  return results.rows;
}

async function findAllEnabled(options = {}) {
  const results = await database.query(
    {
      text: `
        SELECT
          *
        FROM
          source_feeds
        WHERE
          enabled = true
          AND license <> ''
        ORDER BY
          url ASC
        ;`,
    },
    options,
  );

  return results.rows;
}

async function setEnabled(id, enabled, options = {}) {
  const cleanValues = validator({ id, enabled }, { id: 'required', enabled: 'required' });

  const results = await database.query(
    {
      text: `
        UPDATE source_feeds SET
          enabled = $2
        WHERE
          id = $1
        RETURNING
          *
        ;`,
      values: [cleanValues.id, cleanValues.enabled],
    },
    options,
  );

  return results.rows[0] ?? null;
}

async function touchLastFetched(id, options = {}) {
  const results = await database.query(
    {
      text: `
        UPDATE source_feeds SET
          last_fetched_at = (now() at time zone 'utc')
        WHERE
          id = $1
        RETURNING
          last_fetched_at
        ;`,
      values: [id],
    },
    options,
  );

  return results.rows[0]?.last_fetched_at ?? null;
}

export default Object.freeze({
  create,
  findAll,
  findAllEnabled,
  setEnabled,
  touchLastFetched,
});
