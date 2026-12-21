// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

if (!globalThis.PointerEvent) {
  globalThis.PointerEvent = class PointerEvent extends MouseEvent {
    constructor(type, params = {}) {
      super(type, params);
      this.pointerId = params.pointerId;
      this.pointerType = params.pointerType || 'mouse';
    }
  };
}

const swrState = vi.hoisted(() => ({
  queue: {
    body: [
      {
        id: 'c1',
        owner_username: 'autora',
        slug: 'materia-em-revisao',
        title: 'Matéria em revisão',
        body: 'Corpo da matéria em revisão.',
        status: 'in_review',
        updated_at: '2026-01-02T10:00:00.000Z',
        section_id: null,
        kind: 'news',
      },
      {
        id: 'c2',
        owner_username: 'autora',
        slug: 'materia-agendada',
        title: 'Matéria agendada',
        body: 'Corpo agendado.',
        status: 'scheduled',
        scheduled_at: '2026-02-01T10:00:00.000Z',
        updated_at: '2026-01-02T10:00:00.000Z',
        section_id: null,
        kind: 'news',
      },
    ],
  },
  published: { body: [] },
  sections: { body: [] },
  mutateQueue: vi.fn(),
  mutatePublished: vi.fn(),
}));

vi.mock('swr', () => ({
  default: (key) => {
    if (key === '/api/v1/editorial/contents') {
      return { data: swrState.queue, error: null, isLoading: false, mutate: swrState.mutateQueue };
    }
    if (key === '/api/v1/editorial/contents?status=published') {
      return { data: swrState.published, error: null, isLoading: false, mutate: swrState.mutatePublished };
    }
    if (key === '/api/v1/sections') {
      return { data: swrState.sections, error: null, isLoading: false, mutate: vi.fn() };
    }
    return { data: undefined, error: null, isLoading: false, mutate: vi.fn() };
  },
}));

vi.mock('pages/interface', () => ({
  useUser: () => ({ user: { features: ['review:content', 'publish:content'] }, isLoading: false }),
  createErrorMessage: (body) => body?.message || 'erro',
}));

vi.mock('@/TabNewsUI', () => ({
  Box: ({ as: Comp = 'div', children, ...props }) => <Comp {...props}>{children}</Comp>,
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
  Flash: ({ children }) => <div role="status">{children}</div>,
  Heading: ({ as: Comp = 'h2', children, ...props }) => <Comp {...props}>{children}</Comp>,
  Link: ({ children, href }) => <a href={href}>{children}</a>,
  SegmentedControl: Object.assign(({ children, ...props }) => <div {...props}>{children}</div>, {
    Button: ({ children, selected, onClick }) => (
      <button role="tab" aria-selected={selected} onClick={onClick}>
        {children}
      </button>
    ),
  }),
  Text: ({ as: Comp = 'span', children, ...props }) => <Comp {...props}>{children}</Comp>,
  Viewer: ({ value }) => <div data-testid="viewer">{value}</div>,
}));

import EditorialPanel from '@/EditorialPanel';

describe('EditorialPanel', () => {
  beforeEach(() => {
    swrState.mutateQueue.mockReset();
    swrState.mutatePublished.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('mostra abas, seleciona ativa e dispara ação no endpoint esperado', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ id: 'c1', status: 'published' }),
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<EditorialPanel />);

    const reviewTab = screen.getByRole('tab', { name: /Revisão/i });
    const scheduledTab = screen.getByRole('tab', { name: /Agendadas/i });
    const publishedTab = screen.getByRole('tab', { name: /Publicadas/i });

    expect(reviewTab).toBeTruthy();
    expect(scheduledTab).toBeTruthy();
    expect(publishedTab).toBeTruthy();
    expect(reviewTab.getAttribute('aria-selected')).toBe('true');

    expect(screen.getByText('Matéria em revisão')).toBeTruthy();

    fireEvent.click(scheduledTab);
    expect(screen.getByRole('tab', { name: /Agendadas/i }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Matéria agendada')).toBeTruthy();

    fireEvent.click(reviewTab);
    fireEvent.click(screen.getByRole('button', { name: /Aprovar e publicar/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/contents/autora/materia-em-revisao',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ status: 'published' }),
        }),
      );
    });
  });
});
