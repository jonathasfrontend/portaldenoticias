exports.up = (pgm) => {
  pgm.createTable('entitlements', {
    id: {
      type: 'uuid',
      default: pgm.func('gen_random_uuid()'),
      notNull: true,
      primaryKey: true,
    },

    user_id: {
      type: 'uuid',
      notNull: true,
      references: 'users(id)',
      onDelete: 'CASCADE',
    },

    plan: {
      type: 'text',
      notNull: true,
      check: "plan IN ('monthly', 'annual')",
    },

    provider: {
      type: 'text',
      notNull: true,
    },

    provider_ref: {
      type: 'text',
    },

    started_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func("(now() at time zone 'utc')"),
    },

    expires_at: {
      type: 'timestamptz',
    },

    revoked_at: {
      type: 'timestamptz',
    },
  });

  // Webhook idempotente: o mesmo evento do gateway (`provider` + `provider_ref`)
  // só pode originar uma entitlement.
  pgm.addConstraint('entitlements', 'entitlements_provider_ref_unique', {
    unique: ['provider', 'provider_ref'],
  });

  pgm.createIndex('entitlements', ['user_id', 'expires_at']);
};

exports.down = (pgm) => {
  pgm.dropTable('entitlements');
};
