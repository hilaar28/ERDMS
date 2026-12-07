import React from 'react';

export interface ChartSegment {
  label: string;
  value: number;
  color: string;
}

export interface ChartRow {
  label: string;
  segments: ChartSegment[];
}

export interface ChartPoint {
  label: string;
  value: number;
}

export interface BarItem {
  label: string;
  value: number;
}

export const StackedBarChart: React.FC<{ title: string; rows: ChartRow[] }> = ({ title, rows }) => {
  const segments = rows[0]?.segments || [];
  const total = rows.reduce((sum, row) => sum + row.segments.reduce((rowSum, segment) => rowSum + segment.value, 0), 0);

  return (
    <section aria-label={title} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '1rem', background: 'white' }}>
      <h3 style={{ margin: '0 0 1rem' }}>{title}</h3>
      {total > 0 ? rows.map(row => {
        const rowTotal = row.segments.reduce((sum, segment) => sum + segment.value, 0);
        return (
          <div key={row.label} style={{ display: 'grid', gridTemplateColumns: '92px 1fr', alignItems: 'center', gap: '0.75rem', marginBottom: '0.8rem' }}>
            <span style={{ color: '#475569', fontSize: '0.85rem' }}>{row.label}</span>
            <div role="img" aria-label={`${row.label}: ${row.segments.map(segment => `${segment.label} ${segment.value}`).join(', ')}`} style={{ display: 'flex', height: 22, overflow: 'hidden', borderRadius: 5, background: '#f1f5f9' }}>
              {row.segments.filter(segment => segment.value > 0).map(segment => (
                <div
                  key={segment.label}
                  title={`${segment.label}: ${segment.value}`}
                  style={{ flex: `${segment.value} 1 0`, minWidth: 4, backgroundColor: segment.color, transition: 'flex 200ms ease' }}
                />
              ))}
            </div>
            <span style={{ gridColumn: '2', color: '#64748b', fontSize: '0.75rem' }}>{rowTotal} total</span>
          </div>
        );
      }) : <p style={{ color: '#64748b', margin: 0 }}>No data for this period.</p>}
      {segments.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.75rem' }}>
          {segments.map(segment => (
            <span key={segment.label} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#475569', fontSize: '0.75rem' }}>
              <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 2, background: segment.color }} />{segment.label}
            </span>
          ))}
        </div>
      )}
    </section>
  );
};

export const TrendLineChart: React.FC<{ title: string; points: ChartPoint[] }> = ({ title, points }) => {
  const width = 640;
  const height = 220;
  const paddingX = 26;
  const paddingTop = 18;
  const paddingBottom = 36;
  const plotHeight = height - paddingTop - paddingBottom;
  const plotWidth = width - paddingX * 2;
  const maximum = Math.max(1, ...points.map(point => point.value));
  const coordinates = points.map((point, index) => ({
    x: points.length > 1 ? paddingX + (index / (points.length - 1)) * plotWidth : width / 2,
    y: paddingTop + plotHeight - (point.value / maximum) * plotHeight,
    ...point
  }));
  const polyline = coordinates.map(point => `${point.x},${point.y}`).join(' ');

  return (
    <section aria-label={title} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '1rem', background: 'white' }}>
      <h3 style={{ margin: '0 0 0.5rem' }}>{title}</h3>
      {points.length > 0 ? (
        <svg role="img" aria-label={`${title}: ${points.map(point => `${point.label} ${point.value}`).join(', ')}`} viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', display: 'block' }}>
          {[0, 0.5, 1].map(fraction => {
            const y = paddingTop + plotHeight * fraction;
            return <line key={fraction} x1={paddingX} x2={width - paddingX} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="3 4" />;
          })}
          {coordinates.length > 1 && <polyline points={polyline} fill="none" stroke="#6d28d9" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
          {coordinates.map((point, index) => (
            <g key={`${point.label}-${index}`}>
              <circle cx={point.x} cy={point.y} r="4" fill="#6d28d9" />
              <text x={point.x} y={height - 10} textAnchor="middle" fontSize="11" fill="#64748b">{point.label}</text>
            </g>
          ))}
        </svg>
      ) : <p style={{ color: '#64748b', margin: 0 }}>No records in this period.</p>}
    </section>
  );
};

export const HorizontalBarChart: React.FC<{ title: string; items: BarItem[]; emptyMessage?: string }> = ({ title, items, emptyMessage = 'No data for this period.' }) => {
  const maximum = Math.max(1, ...items.map(item => item.value));

  return (
    <section aria-label={title} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '1rem', background: 'white' }}>
      <h3 style={{ margin: '0 0 1rem' }}>{title}</h3>
      {items.length > 0 ? items.map(item => (
        <div key={item.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(86px, 130px) 1fr 32px', alignItems: 'center', gap: '0.65rem', marginBottom: '0.65rem' }}>
          <span title={item.label} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#475569', fontSize: '0.82rem' }}>{item.label}</span>
          <div role="img" aria-label={`${item.label}: ${item.value}`} style={{ height: 12, borderRadius: 6, background: '#f1f5f9', overflow: 'hidden' }}>
            <div style={{ width: `${Math.max(item.value > 0 ? 2 : 0, (item.value / maximum) * 100)}%`, height: '100%', borderRadius: 6, background: '#7c3aed' }} />
          </div>
          <strong style={{ textAlign: 'right', fontSize: '0.8rem', color: '#334155' }}>{item.value}</strong>
        </div>
      )) : <p style={{ color: '#64748b', margin: 0 }}>{emptyMessage}</p>}
    </section>
  );
};
