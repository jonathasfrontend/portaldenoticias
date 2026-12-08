exports.up = (pgm) => {
  pgm.createTable('push_subscriptions', {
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

    endpoint: {
      type: 'text',
      notNull: true,
      unique: true,
    },

    p256dh: {
      type: 'text',
      notNull: true,
    },

    auth: {
      type: 'text',
      notNull: true,
    },

    user_agent: {
      type: 'text',
    },

    created_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.createIndex('push_subscriptions', ['user_id']);
};

exports.down = (pgm) => {
  pgm.dropTable('push_subscriptions');
};
