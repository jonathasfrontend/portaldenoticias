import { fireEvent, render, screen } from '@testing-library/react';

const swrMock = vi.fn();

vi.mock('swr', () => ({
  default: (...args) => swrMock(...args),
}));

import BreakingBar from 'pages/interface/components/BreakingBar';

describe('BreakingBar', () => {
  beforeEach(() => {
    swrMock.mockReset();
    sessionStorage.clear();
  });

  it('renderiza a faixa com uma única região aria-live e link do plantão', () => {
    swrMock.mockReturnValue({
      data: { body: [{ id: 'b1', title: 'Aconteceu agora', owner_username: 'ana', slug: 'aconteceu' }] },
    });

    const { container } = render(<BreakingBar />);

    expect(screen.getByRole('status').getAttribute('aria-live')).toBe('polite');
    expect(container.querySelectorAll('[aria-live]')).toHaveLength(1);

    const link = screen.getByRole('link', { name: 'Aconteceu agora' });
    expect(link.getAttribute('href')).toBe('/ana/aconteceu');
  });

  it('fecha a faixa e grava o id dispensado no sessionStorage', () => {
    swrMock.mockReturnValue({
      data: { body: [{ id: 'b1', title: 'Aconteceu agora', owner_username: 'ana', slug: 'aconteceu' }] },
    });

    render(<BreakingBar />);

    fireEvent.click(screen.getByRole('button', { name: 'Fechar faixa de plantão' }));

    expect(screen.queryByRole('status')).toBeNull();
    expect(sessionStorage.getItem('breaking-bar-dismissed')).toBe('b1');
  });

  it('não renderiza nada quando não há dados', () => {
    swrMock.mockReturnValue({ data: { body: [] } });

    const { container } = render(<BreakingBar />);

    expect(container.firstChild).toBeNull();
  });
});
