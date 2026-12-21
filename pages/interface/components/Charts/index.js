import { Bar, BarChart as RechartsBarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';

import { useTheme } from '@/TabNewsUI';

export function BarChart({ title, data, yDataKey, name, fill = 'var(--chart-1)', xDataKey = 'date' }) {
  const { resolvedColorMode } = useTheme();

  return (
    <div className="rounded-2xl border border-border p-4" data-color-mode={resolvedColorMode}>
      <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
      <div className="mt-2 h-[140px] w-full">
        <ResponsiveContainer>
          <RechartsBarChart height={400} data={data}>
            <XAxis dataKey={xDataKey} tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }} />
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--popover)',
                color: 'var(--popover-foreground)',
                border: '1px solid var(--border)',
              }}
            />
            <Bar type="monotone" dataKey={yDataKey} name={name} fill={fill} />
          </RechartsBarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
