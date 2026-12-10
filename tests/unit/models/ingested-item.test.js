import ingestedItem from 'models/ingested-item';

describe('ingested-item model', () => {
  describe('canonicalizeUrl', () => {
    it('remove fragmento, utm_* e barra final, e normaliza host', () => {
      const canonical = ingestedItem.canonicalizeUrl(
        'https://Portal.Exemplo.com/noticia/1/?utm_source=rss&utm_medium=feed#topo',
      );

      expect(canonical).toBe('https://portal.exemplo.com/noticia/1');
    });

    it('preserva query legítima', () => {
      const canonical = ingestedItem.canonicalizeUrl('https://exemplo.com/post?id=42');

      expect(canonical).toBe('https://exemplo.com/post?id=42');
    });
  });

  describe('hashUrl', () => {
    it('mesma matéria com utm diferente gera o mesmo hash (dedupe)', () => {
      const a = ingestedItem.hashUrl('https://portal.exemplo.com/noticia/1?utm_source=rss');
      const b = ingestedItem.hashUrl('https://portal.exemplo.com/noticia/1?utm_source=newsletter');

      expect(a).toBe(b);
      expect(a).toMatch(/^[0-9a-f]{64}$/);
    });
  });
});
