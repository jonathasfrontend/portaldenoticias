import titleVariant from 'models/title-variant';

describe('title-variant model', () => {
  describe('pickVariant', () => {
    it('retorna sempre A quando percent é 0 (flag desligada)', () => {
      for (let i = 0; i < 50; i++) {
        const variant = titleVariant.pickVariant({ contentId: `content-${i}`, userAgent: 'ua', percent: 0 });
        expect(variant).toBe('A');
      }
    });

    it('retorna sempre B quando percent é 100', () => {
      for (let i = 0; i < 50; i++) {
        const variant = titleVariant.pickVariant({ contentId: `content-${i}`, userAgent: 'ua', percent: 100 });
        expect(variant).toBe('B');
      }
    });

    it('é determinístico: mesma entrada, mesmo bucket', () => {
      const input = {
        contentId: '617d4996-63b1-4370-ba7c-0f03c651c80a',
        userAgent: 'Mozilla/5.0 Windows',
        percent: 50,
      };
      const first = titleVariant.pickVariant(input);

      for (let i = 0; i < 10; i++) {
        expect(titleVariant.pickVariant(input)).toBe(first);
      }
    });

    it('divide aproximadamente 50/50 com percent 50', () => {
      let variantB = 0;
      const total = 2000;

      for (let i = 0; i < total; i++) {
        const variant = titleVariant.pickVariant({
          contentId: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
          userAgent: 'E2E-LoadTest/1.0',
          percent: 50,
        });

        if (variant === 'B') variantB++;
      }

      const ratio = variantB / total;
      expect(ratio).toBeGreaterThan(0.4);
      expect(ratio).toBeLessThan(0.6);
    });
  });

  describe('getTitle', () => {
    it('retorna controle quando não há título variante', () => {
      const result = titleVariant.getTitle({
        contentId: 'id',
        controlTitle: 'Título controle',
        variantTitle: null,
        userAgent: 'ua',
        percent: 100,
      });

      expect(result).toStrictEqual({ title: 'Título controle', variant: 'A' });
    });

    it('retorna variante quando o bucket cai no teste', () => {
      const result = titleVariant.getTitle({
        contentId: 'id',
        controlTitle: 'Controle',
        variantTitle: 'Variante',
        userAgent: 'ua',
        percent: 100,
      });

      expect(result).toStrictEqual({ title: 'Variante', variant: 'B' });
    });
  });

  describe('getPercent', () => {
    it('clamp valores fora de 0-100', () => {
      const original = process.env.AB_TITLE_PERCENT;

      try {
        process.env.AB_TITLE_PERCENT = '-5';
        expect(titleVariant.getPercent()).toBe(0);

        process.env.AB_TITLE_PERCENT = '250';
        expect(titleVariant.getPercent()).toBe(100);

        process.env.AB_TITLE_PERCENT = '50';
        expect(titleVariant.getPercent()).toBe(50);
      } finally {
        if (original === undefined) delete process.env.AB_TITLE_PERCENT;
        else process.env.AB_TITLE_PERCENT = original;
      }
    });
  });
});
