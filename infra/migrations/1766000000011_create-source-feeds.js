exports.up = (pgm) => {
  // Fase 3, Item 3 — ingestão de fontes externas. `license` é obrigatório:
  // só entra no banco o que a licença da fonte permitir (relatório §7).
  pgm.createTable('source_feeds', {
    id: {
      type: 'uuid',
      default: pgm.func('gen_random_uuid()'),
      notNull: true,
      primaryKey: true,
    },

    url: {
      type: 'text',
      notNull: true,
      unique: true,
    },

    license: {
      type: 'text',
      notNull: true,
    },

    enabled: {
      type: 'boolean',
      notNull: true,
      default: true,
    },

    last_fetched_at: {
      type: 'timestamptz',
    },
  });

  pgm.createTable('ingested_items', {
    id: {
      type: 'uuid',
      default: pgm.func('gen_random_uuid()'),
      notNull: true,
      primaryKey: true,
    },

    source_feed_id: {
      type: 'uuid',
      notNull: true,
      references: 'source_feeds(id)',
      onDelete: 'CASCADE',
    },

    external_id: {
      type: 'text',
    },

    // Dedupe: sha256 da URL canônica do item original.
    hash: {
      type: 'text',
      notNull: true,
    },

    title: {
      type: 'text',
    },

    // Link de origem SEMPRE presente — atribuição obrigatória.
    url: {
      type: 'text',
      notNull: true,
    },

    ingested_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func("(now() at time zone 'utc')"),
    },
  });

  pgm.addConstraint('ingested_items', 'ingested_items_feed_hash_unique', {
    unique: ['source_feed_id', 'hash'],
  });

  pgm.createIndex('ingested_items', 'source_feed_id');
  pgm.createIndex('ingested_items', 'ingested_at');
};

exports.down = (pgm) => {
  pgm.dropTable('ingested_items');
  pgm.dropTable('source_feeds');
};
