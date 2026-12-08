exports.up = (pgm) => {
  pgm.createTable('home_slots', {
    id: {
      type: 'uuid',
      default: pgm.func('gen_random_uuid()'),
      notNull: true,
      primaryKey: true,
    },

    slot_key: {
      type: 'text',
      notNull: true,
      unique: true,
    },

    content_id: {
      type: 'uuid',
      notNull: true,
      references: 'contents(id)',
      onDelete: 'CASCADE',
    },

    position: {
      type: 'integer',
      notNull: true,
      default: 0,
    },

    expires_at: {
      type: 'timestamptz',
    },

    updated_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },
  });

  pgm.addColumns('contents', {
    editorial_priority: {
      type: 'integer',
      default: 0,
    },
  });

  pgm.createIndex('home_slots', ['position']);
};

exports.down = (pgm) => {
  pgm.dropColumns('contents', ['editorial_priority']);
  pgm.dropTable('home_slots');
};
