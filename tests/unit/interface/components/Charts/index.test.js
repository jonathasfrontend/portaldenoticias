import { render, screen } from '@testing-library/react';

const rechartsProps = vi.hoisted(() => ({ last: null }));

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div data-testid="responsive">{children}</div>,
  BarChart: (props) => {
    rechartsProps.last = props;
    return <div data-testid="bar-chart">{props.children}</div>;
  },
  XAxis: (props) => {
    rechartsProps.lastXAxis = props;
    return <div data-testid="x-axis" />;
  },
  Tooltip: (props) => {
    rechartsProps.lastTooltip = props;
    return <div data-testid="tooltip" />;
  },
  Bar: (props) => {
    rechartsProps.lastBar = props;
    return <div data-testid="bar" />;
  },
}));

const themeState = vi.hoisted(() => ({ resolvedColorMode: 'light' }));

vi.mock('@/TabNewsUI', () => ({
  useTheme: () => ({ resolvedColorMode: themeState.resolvedColorMode }),
}));

import { BarChart } from '@/Charts';

describe('Charts.BarChart', () => {
  it('usa tokens editoriais por padrão e acompanha resolvedColorMode', () => {
    const data = [{ date: '2026-01-01', views: 10 }];
    const { rerender } = render(<BarChart title="Visualizações" data={data} yDataKey="views" name="Views" />);

    expect(screen.getByText('Visualizações')).toBeTruthy();
    expect(rechartsProps.lastBar.fill).toBe('var(--chart-1)');
    expect(rechartsProps.lastTooltip.contentStyle.backgroundColor).toBe('var(--popover)');
    expect(rechartsProps.lastTooltip.contentStyle.color).toBe('var(--popover-foreground)');
    expect(rechartsProps.lastTooltip.contentStyle.border).toContain('var(--border)');
    expect(rechartsProps.lastXAxis.tick.fill).toBe('var(--muted-foreground)');

    themeState.resolvedColorMode = 'dark';
    rerender(<BarChart title="Visualizações" data={data} yDataKey="views" name="Views" />);

    expect(rechartsProps.lastBar.fill).toBe('var(--chart-1)');
    expect(rechartsProps.lastTooltip.contentStyle.backgroundColor).toBe('var(--popover)');
  });
});
