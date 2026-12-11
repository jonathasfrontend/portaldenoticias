// PERF-001 (auditoria): índices para as consultas centrais de leitura.
// As migrations das Fases 2/3 já cobrem follows, entitlements, live_posts,
// subscriptions e push_subscriptions; aqui ficam os dois buracos em
// `contents`, que sustentam ranking, feed, recentes e perfil.
// `pgm.sql` direto para não depender da sintaxe de ordenação do helper.
exports.up = (pgm) => {
  // Listagens públicas (ranking, feed, recentes, RSS): raízes publicadas
  // ordenadas por publicação — índice parcial cobre o filtro de status.
  pgm.sql(
    "CREATE INDEX contents_published_roots_idx ON contents (published_at DESC) WHERE status = 'published' AND parent_id IS NULL;",
  );

  // Perfil do autor e contagens por dono.
  pgm.sql("CREATE INDEX contents_owner_status_idx ON contents (owner_id, status);");
};

exports.down = (pgm) => {
  pgm.sql("DROP INDEX IF EXISTS contents_owner_status_idx;");
  pgm.sql("DROP INDEX IF EXISTS contents_published_roots_idx;");
};
