import crypto from 'node:crypto';

import database from 'infra/database.js';
import validator from 'models/validator.js';

// Dedupe do Item 3: hash sha256 da URL canônica do item original. Duas
// fontes que linkam a mesma matéria com parâmetros de campanha diferentes
// apontam para o mesmo hash (`UNIQUE (source_feed_id, hash)` no DDL).
function canonicalizeUrl(rawUrl) {
  const url = new URL(rawUrl);

  url.hash = '';
  url.hostname = url.hostname.toLowerCase();

  if (url.pathname !== '/' && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.replace(/\/+$/, '');
  }

  for (const key of [...url.searchParams.keys()]) {
    if (key.toLowerCase().startsWith('utm_')) {
      url.searchParams.delete(key);
    }
  }

  return url.toString();
}

function hashUrl(rawUrl) {
  return crypto.createHash('sha256').update(canonicalizeUrl(rawUrl)).digest('hex');
}

function validateInsertInput(input) {
  return validator(input, {
    source_feed_id: 'required',
    hash: 'required',
    url: 'required',
    title: 'optional',
    external_id: 'optional',
  });
}

// Idempotente por `(source_feed_id, hash)`: item já ingerido é ignorado.
// Retorna `{ item, duplicated }` no mesmo formato do grant de entitlements.
async function insertIfNew(postedItem, options = {}) {
  const cleanValues = validateInsertInput(postedItem);

  const insertQuery = {
    text: `
      INSERT INTO
        ingested_items (source_feed_id, external_id, hash, title, url)
      VALUES
        ($1, $2, $3, $4, $5)
      ON CONFLICT (source_feed_id, hash) DO NOTHING
      RETURNING
        *
      ;`,
    values: [cleanValues.source_feed_id, cleanValues.external_id, cleanValues.hash, cleanValues.title, cleanValues.url],
  };

  const insertResults = await database.query(insertQuery, options);

  if (insertResults.rows.length) {
    return { item: insertResults.rows[0], duplicated: false };
  }

  const existingResults = await database.query(
    {
      text: `
        SELECT
          *
        FROM
          ingested_items
        WHERE
          source_feed_id = $1
          AND hash = $2
        LIMIT 1
        ;`,
      values: [cleanValues.source_feed_id, cleanValues.hash],
    },
    options,
  );

  return { item: existingResults.rows[0] ?? null, duplicated: true };
}

async function findRecent({ limit = 50 } = {}, options = {}) {
  const cleanValues = validator({ limit }, { limit: 'optional' });

  const results = await database.query(
    {
      text: `
        SELECT
          ingested_items.*,
          source_feeds.url AS feed_url,
          source_feeds.license AS feed_license
        FROM
          ingested_items
        JOIN
          source_feeds ON source_feeds.id = ingested_items.source_feed_id
        ORDER BY
          ingested_at DESC
        LIMIT
          $1
        ;`,
      values: [cleanValues.limit ?? 50],
    },
    options,
  );

  return results.rows;
}

export default Object.freeze({ canonicalizeUrl, hashUrl, insertIfNew, findRecent });
