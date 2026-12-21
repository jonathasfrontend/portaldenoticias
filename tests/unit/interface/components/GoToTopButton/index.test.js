import { act, fireEvent, render, screen } from '@testing-library/react';

import GoToTopButton from '@/GoToTopButton';

describe('GoToTopButton', () => {
  const originalIntersectionObserver = global.IntersectionObserver;

  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    global.IntersectionObserver = originalIntersectionObserver;
    document.body.innerHTML = '';
  });

  it('mostra o botão quando o alvo não intersecta e rola ao topo no clique', () => {
    let observerCallback;
    const observe = vi.fn();
    const disconnect = vi.fn();

    const IntersectionObserverMock = vi.fn((callback) => {
      observerCallback = callback;
      return { observe, disconnect, unobserve: vi.fn() };
    });
    vi.stubGlobal('IntersectionObserver', IntersectionObserverMock);

    const target = document.createElement('div');
    target.id = 'header';
    document.body.appendChild(target);

    render(<GoToTopButton target="header" />);

    expect(IntersectionObserverMock).toHaveBeenCalled();
    expect(observe).toHaveBeenCalledWith(target);

    const button = screen.getByRole('button', { name: 'Retornar ao topo' });
    fireEvent.click(button);
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    act(() => {
      observerCallback([{ isIntersecting: true }]);
    });
    expect(screen.queryByRole('button', { name: 'Retornar ao topo' })).toBeNull();

    act(() => {
      observerCallback([{ isIntersecting: false }]);
    });
    expect(screen.getByRole('button', { name: 'Retornar ao topo' })).toBeTruthy();
  });

  it('não renderiza quando IntersectionObserver não existe', () => {
    // @ts-expect-error - jsdom cleanup
    delete global.IntersectionObserver;
    const target = document.createElement('div');
    target.id = 'header';
    document.body.appendChild(target);

    const { container } = render(<GoToTopButton target="header" />);
    expect(container.firstChild).toBeNull();
  });
});
