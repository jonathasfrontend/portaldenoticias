// P2.3 / Bloco 2 (2FA hardening): rate limit persistente por usuário no
// lugar do `Map` de processo. Aditiva: colunas com default, sem backfill.
exports.up = (pgm) => {
  pgm.addColumns('user_totp_secrets', {
    failed_attempts: {
      type: 'integer',
      notNull: true,
      default: 0,
    },

    last_failed_at: {
      type: 'timestamptz',
    },
  });
};

exports.down = (pgm) => {
  pgm.dropColumns('user_totp_secrets', ['failed_attempts', 'last_failed_at']);
};
