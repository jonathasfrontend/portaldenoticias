// P2.3 / Bloco 2 (2FA recovery codes — decisão A do Jonathas): códigos de uso
// único gravados como HMAC-SHA256 (nunca em claro). Aditiva.
exports.up = (pgm) => {
  pgm.createTable('user_totp_recovery_codes', {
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

    code_hash: {
      type: 'text',
      notNull: true,
    },

    used_at: {
      type: 'timestamptz',
    },

    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('now()'),
    },
  });

  pgm.createIndex('user_totp_recovery_codes', 'user_id');
};

exports.down = (pgm) => {
  pgm.dropTable('user_totp_recovery_codes');
};
