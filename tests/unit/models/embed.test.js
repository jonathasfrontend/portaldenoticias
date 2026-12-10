import embed from 'models/embed';

describe('embed model', () => {
  describe('parseEmbed', () => {
    it('parseia YouTube watch em iframe', () => {
      const parsed = embed.parseEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ');

      expect(parsed).toStrictEqual({
        kind: 'iframe',
        provider: 'youtube',
        src: 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0',
      });
    });

    it('parseia youtu.be em iframe', () => {
      const parsed = embed.parseEmbed('https://youtu.be/dQw4w9WgXcQ');

      expect(parsed.provider).toBe('youtube');
      expect(parsed.src).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0');
    });

    it('parseia Vimeo em iframe', () => {
      const parsed = embed.parseEmbed('https://vimeo.com/123456789');

      expect(parsed).toStrictEqual({
        kind: 'iframe',
        provider: 'vimeo',
        src: 'https://player.vimeo.com/video/123456789',
      });
    });

    it('parseia áudio externo', () => {
      const parsed = embed.parseEmbed('https://cdn.exemplo.com/episodio-1.mp3');

      expect(parsed.kind).toBe('audio');
      expect(parsed.src).toBe('https://cdn.exemplo.com/episodio-1.mp3');
    });

    it('rejeita javascript: e data: (mesmo constraint do sanitizer)', () => {
      expect(embed.parseEmbed('javascript:alert(1)')).toBeNull();
      expect(embed.parseEmbed('data:text/html,<script>alert(1)</script>')).toBeNull();
    });

    it('rejeita URL inválida e provedor desconhecido', () => {
      expect(embed.parseEmbed('não é url')).toBeNull();
      expect(embed.parseEmbed('https://exemplo.com/video')).toBeNull();
      expect(embed.parseEmbed(null)).toBeNull();
    });
  });

  describe('isValidEmbedUrl', () => {
    it('aceita http(s) de provedor suportado e rejeita o resto', () => {
      expect(embed.isValidEmbedUrl('https://www.youtube.com/watch?v=abc')).toBe(true);
      expect(embed.isValidEmbedUrl('javascript:alert(1)')).toBe(false);
      expect(embed.isValidEmbedUrl('http://exemplo.com/arquivo.txt')).toBe(false);
    });
  });
});
