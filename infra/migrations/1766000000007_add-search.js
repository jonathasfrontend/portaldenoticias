exports.up = (pgm) => {
  pgm.sql('CREATE EXTENSION IF NOT EXISTS pg_trgm;');
  pgm.sql('CREATE EXTENSION IF NOT EXISTS unaccent;');

  pgm.sql(`
    ALTER TABLE contents ADD COLUMN search_tsv tsvector
      GENERATED ALWAYS AS (
        to_tsvector('portuguese', coalesce(title, '') || ' ' || coalesce(body, ''))
      ) STORED;
  `);

  pgm.sql('CREATE INDEX contents_search_idx ON contents USING gin (search_tsv);');
  pgm.sql('CREATE INDEX contents_title_trgm_idx ON contents USING gin (title gin_trgm_ops);');
};

exports.down = (pgm) => {
  pgm.sql('DROP INDEX IF EXISTS contents_title_trgm_idx;');
  pgm.sql('DROP INDEX IF EXISTS contents_search_idx;');
  pgm.sql('ALTER TABLE contents DROP COLUMN IF EXISTS search_tsv;');
  pgm.sql('DROP EXTENSION IF EXISTS unaccent;');
  pgm.sql('DROP EXTENSION IF EXISTS pg_trgm;');
};
