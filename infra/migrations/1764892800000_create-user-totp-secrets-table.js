exports.up = (pgm) => {
  pgm.createTable('user_totp_secrets', {
    user_id: {
      type: 'uuid',
      notNull: true,
      primaryKey: true,
      references: 'users(id)',
      onDelete: 'CASCADE',
    },

    secret: {
      type: 'text',
      notNull: true,
    },

    enabled_at: {
      type: 'timestamp with time zone',
    },

    created_at: {
      type: 'timestamp with time zone',
      notNull: true,
      default: pgm.func("(now() at time zone 'utc')"),
    },
  });
};

exports.down = (pgm) => {
  pgm.dropTable('user_totp_secrets');
};
