exports.up = (pgm) => {
  pgm.createTable('subscriptions', {
    id: {
      type: 'uuid',
      default: pgm.func('gen_random_uuid()'),
      notNull: true,
      primaryKey: true,
    },

    email: {
      type: 'text',
      notNull: true,
      unique: true,
    },

    opt_in_at: {
      type: 'timestamptz',
      notNull: true,
      default: pgm.func('NOW()'),
    },

    frequency: {
      type: 'text',
      notNull: true,
      default: 'daily',
      check: `frequency IN ('daily', 'weekly')`,
    },

    unsubscribed_at: {
      type: 'timestamptz',
    },

    // Opt-in duplo: a inscrição só recebe envios depois de confirmar o token
    // enviado por e-mail. O mesmo token serve para o descadastro em 1 clique.
    confirmation_token: {
      type: 'uuid',
      notNull: true,
      default: pgm.func('gen_random_uuid()'),
    },

    confirmed_at: {
      type: 'timestamptz',
    },
  });

  pgm.createIndex('subscriptions', ['confirmed_at'], {
    name: 'subscriptions_confirmed_at_idx',
    where: 'unsubscribed_at IS NULL',
  });
};

exports.down = (pgm) => {
  pgm.dropTable('subscriptions');
};
