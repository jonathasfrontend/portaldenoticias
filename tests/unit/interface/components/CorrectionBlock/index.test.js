import { render } from '@testing-library/react';

import CorrectionBlock from 'pages/interface/components/CorrectionBlock';

describe('CorrectionBlock', () => {
  const publishedAt = '2026-12-01T10:00:00.000Z';
  const updatedAt = '2026-12-05T14:32:00.000Z';

  it('renderiza as correções com data', () => {
    const { container } = render(
      <CorrectionBlock
        corrections={[
          {
            id: 'correction-1',
            text: 'Corrigimos o nome da instituição citada.',
            created_at: '2026-12-05T14:32:00.000Z',
          },
        ]}
        publishedAt={publishedAt}
        updatedAt={publishedAt}
      />,
    );

    expect(container.textContent).toContain('Correções');
    expect(container.textContent).toContain('Corrigimos o nome da instituição citada.');
    expect(container.textContent).toContain('5 de dezembro de 2026');
  });

  it('avisa quando a matéria foi atualizada sem correção registrada', () => {
    const { container } = render(<CorrectionBlock corrections={[]} publishedAt={publishedAt} updatedAt={updatedAt} />);

    expect(container.textContent).toContain('Esta matéria foi atualizada em');
    expect(container.textContent).not.toContain('Correções');
  });

  it('não renderiza nada sem correção e sem atualização', () => {
    const { container } = render(
      <CorrectionBlock corrections={[]} publishedAt={publishedAt} updatedAt={publishedAt} />,
    );

    expect(container.textContent).toBe('');
  });
});
