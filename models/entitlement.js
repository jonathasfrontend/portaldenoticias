import database from 'infra/database.js';
import validator from 'models/validator.js';

const PLAN_DURATION_DAYS = Object.freeze({
  monthly: 30,
  annual: 365,
});

async function findActiveByUserId(userId, options = {}) {
  const cleanValues = validator({ id: userId }, { id: 'required' });

  const query = {
    text: `
      SELECT
        id,
        user_id,
        plan,
        provider,
        provider_ref,
        started_at,
        expires_at,
        revoked_at
      FROM
        entitlements
      WHERE
        user_id = $1
        AND revoked_at IS NULL
        AND (expires_at IS NULL OR expires_at > NOW())
      ORDER BY
        started_at DESC
      LIMIT 1
      ;`,
    values: [cleanValues.id],
  };

  const results = await database.query(query, options);
  return results.rows[0] ?? null;
}

// Idempotente por `(provider, provider_ref)`: o mesmo evento do gateway não
// cria uma segunda entitlement. Retorna `{ entitlement, duplicated }`.
// A extensão de `expires_at` só vale com data explícita do gateway (renovação):
// sem ela, o default é recalculado a cada chamada (drift de `Date.now()`) e um
// replay idêntico estenderia a linha por milissegundos — por isso o conflito
// vira `DO NOTHING` e cai no SELECT abaixo (`duplicated: true`).
async function grant({ user_id, plan, provider, provider_ref, expires_at }, options = {}) {
  const cleanValues = validateGrantInput({ user_id, plan, provider, provider_ref, expires_at });

  const hasExplicitExpiresAt = cleanValues.expires_at != null;

  const finalExpiresAt =
    cleanValues.expires_at ?? new Date(Date.now() + PLAN_DURATION_DAYS[cleanValues.plan] * 24 * 60 * 60 * 1000);

  const onConflictClause = hasExplicitExpiresAt
    ? `
        DO UPDATE SET
          expires_at = GREATEST(entitlements.expires_at, EXCLUDED.expires_at)
        WHERE
          entitlements.revoked_at IS NULL
          AND EXCLUDED.expires_at > entitlements.expires_at`
    : `
        DO NOTHING`;

  const results = await database.query(
    {
      text: `
        INSERT INTO entitlements
          (user_id, plan, provider, provider_ref, expires_at)
        VALUES
          ($1, $2, $3, $4, $5)
        ON CONFLICT
          (provider, provider_ref)${onConflictClause}
        RETURNING
          id, user_id, plan, provider, provider_ref, started_at, expires_at, revoked_at
        ;`,
      values: [cleanValues.user_id, cleanValues.plan, cleanValues.provider, cleanValues.provider_ref, finalExpiresAt],
    },
    options,
  );

  // INSERT novo ou UPDATE de extensão → linha de volta, `duplicated: false`
  // (o WHERE do DO UPDATE só deixa passar linha ativa e estendida).
  // Sem linha (revogada, mesmo/menor expires_at) → busca a existente abaixo.
  if (results.rows.length) {
    return { entitlement: results.rows[0], duplicated: false };
  }

  const existing = await database.query(
    {
      text: `
        SELECT
          id,
          user_id,
          plan,
          provider,
          provider_ref,
          started_at,
          expires_at,
          revoked_at
        FROM
          entitlements
        WHERE
          provider = $1
          AND provider_ref = $2
        LIMIT 1
        ;`,
      values: [cleanValues.provider, cleanValues.provider_ref],
    },
    options,
  );

  return { entitlement: existing.rows[0] ?? null, duplicated: true };
}

// Tombstone de revogação: cobre a inversão de ordem de eventos (revogação
// chega antes de qualquer concessão). Sem linha prévia, cria a linha já
// revogada; com linha ativa, apenas preenche `revoked_at` se nulo (idempotente).
async function revokeWithTombstone(input, options = {}) {
  const cleanValues = validator(input, {
    user_id: 'required',
    plan: 'required',
    provider: 'required',
    provider_ref: 'required',
  });

  const results = await database.query(
    {
      text: `
        INSERT INTO entitlements
          (user_id, plan, provider, provider_ref, expires_at, revoked_at)
        VALUES
          ($1, $2, $3, $4, (now() at time zone 'utc'), (now() at time zone 'utc'))
        ON CONFLICT
          (provider, provider_ref)
        DO UPDATE SET
          revoked_at = COALESCE(entitlements.revoked_at, (now() at time zone 'utc'))
        RETURNING
          id, user_id, plan, provider, provider_ref, started_at, expires_at, revoked_at
        ;`,
      values: [cleanValues.user_id, cleanValues.plan, cleanValues.provider, cleanValues.provider_ref],
    },
    options,
  );

  return results.rows[0] ?? null;
}

async function revokeByProviderRef(provider, providerRef, options = {}) {
  const query = {
    text: `
      UPDATE entitlements SET
        revoked_at = COALESCE(revoked_at, (now() at time zone 'utc'))
      WHERE
        provider = $1
        AND provider_ref = $2
      RETURNING
        id,
        user_id,
        plan,
        provider,
        provider_ref,
        started_at,
        expires_at,
        revoked_at
      ;`,
    values: [provider, providerRef],
  };

  const results = await database.query(query, options);
  return results.rows[0] ?? null;
}

function validateGrantInput(input) {
  return validator(input, {
    user_id: 'required',
    plan: 'required',
    provider: 'required',
    provider_ref: 'required',
    expires_at: 'optional',
  });
}

export default Object.freeze({
  PLAN_DURATION_DAYS,
  findActiveByUserId,
  grant,
  revokeWithTombstone,
  revokeByProviderRef,
});
