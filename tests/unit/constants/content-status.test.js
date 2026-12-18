import {
  CONTENT_STATUSES,
  DELETED_STATUS,
  EDITORIAL_PANEL_STATUSES,
  EDITORIAL_QUEUE_STATUSES,
  EDITORIAL_STATUS_TRANSITIONS,
  FIREWALL_STATUS,
  PUBLIC_CONTENT_STATUSES,
} from 'constants/content-status.js';

describe('constants/content-status', () => {
  it('enum completo com os 7 status vigentes', () => {
    expect(CONTENT_STATUSES).toStrictEqual([
      'draft',
      'in_review',
      'scheduled',
      'published',
      'corrected',
      'deleted',
      'firewall',
    ]);
  });

  it('painel editorial inclui published (BUG-006) e exclui deleted/firewall', () => {
    expect(EDITORIAL_PANEL_STATUSES).toStrictEqual(['draft', 'in_review', 'scheduled', 'published']);
    expect(EDITORIAL_PANEL_STATUSES).not.toContain(DELETED_STATUS);
    expect(EDITORIAL_PANEL_STATUSES).not.toContain(FIREWALL_STATUS);
  });

  it('fila padrão sem ?status tem os três de trabalho', () => {
    expect(EDITORIAL_QUEUE_STATUSES).toStrictEqual(['draft', 'in_review', 'scheduled']);
  });

  it('público = published + corrected (authorization.filterOutput)', () => {
    expect(PUBLIC_CONTENT_STATUSES).toStrictEqual(['published', 'corrected']);
  });

  it('transições editoriais: nenhuma pula a revisão (TRD Fase 1)', () => {
    expect(EDITORIAL_STATUS_TRANSITIONS).toStrictEqual({
      draft: ['in_review', 'deleted'],
      in_review: ['draft', 'scheduled', 'published', 'deleted'],
      scheduled: ['published', 'deleted'],
      published: ['corrected', 'deleted'],
      corrected: ['published', 'deleted'],
    });

    for (const targets of Object.values(EDITORIAL_STATUS_TRANSITIONS)) {
      expect(targets.every((target) => CONTENT_STATUSES.includes(target))).toBe(true);
    }
  });
});
