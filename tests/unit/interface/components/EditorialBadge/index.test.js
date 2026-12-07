import { render } from '@testing-library/react';

import EditorialBadge from 'pages/interface/components/EditorialBadge';

describe('EditorialBadge', () => {
  it.each([
    ['news', 'Notícia'],
    ['analysis', 'Análise'],
    ['opinion', 'Opinião'],
    ['tutorial', 'Tutorial'],
  ])('renderiza o rótulo de %s', (kind, label) => {
    const { container } = render(<EditorialBadge kind={kind} />);

    expect(container.textContent).toBe(label);
  });

  it('não renderiza nada sem kind', () => {
    const { container } = render(<EditorialBadge />);

    expect(container.textContent).toBe('');
  });
});
