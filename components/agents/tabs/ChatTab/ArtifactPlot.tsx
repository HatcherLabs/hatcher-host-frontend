'use client';

import type { ChartArtifact } from './ArtifactRenderer';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const COLORS = ['#22d3ee', '#a3e635', '#f59e0b', '#f472b6', '#818cf8', '#34d399'];

function formatChartTick(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return String(value ?? '');
  const abs = Math.abs(value);
  if (abs > 0 && abs < 0.01) return value.toPrecision(3);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return Number.isInteger(value) ? String(value) : value.toFixed(abs < 1 ? 4 : 2).replace(/\.?0+$/, '');
}

export default function ArtifactPlot({ artifact, width, chartHeight, lineDomain }: {
  artifact: ChartArtifact;
  width: number;
  chartHeight: number;
  lineDomain: [number, number];
}) {
  return artifact.type === 'line' ? (
    <LineChart data={artifact.data} width={width} height={chartHeight}>
      <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
      <XAxis dataKey={artifact.xKey} tick={{ fill: '#a1a1aa', fontSize: 10 }} />
      <YAxis
        tick={{ fill: '#a1a1aa', fontSize: 10 }}
        tickFormatter={formatChartTick}
        width={52}
        domain={lineDomain}
      />
      <Tooltip contentStyle={{ background: '#101014', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 6 }} />
      <Line type="monotone" dataKey={artifact.yKey} stroke={COLORS[0]} strokeWidth={2.25} dot={{ r: 3 }} activeDot={{ r: 4 }} />
    </LineChart>
  ) : artifact.type === 'pie' ? (
    <PieChart width={width} height={chartHeight}>
      <Tooltip contentStyle={{ background: '#101014', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 6 }} />
      <Pie data={artifact.data} dataKey={artifact.yKey} nameKey={artifact.xKey} outerRadius={78} innerRadius={38} paddingAngle={2}>
        {artifact.data.map((_, index) => (
          <Cell key={`slice-${index}`} fill={COLORS[index % COLORS.length]} />
        ))}
      </Pie>
    </PieChart>
  ) : (
    <BarChart data={artifact.data} width={width} height={chartHeight}>
      <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
      <XAxis dataKey={artifact.xKey} tick={{ fill: '#a1a1aa', fontSize: 10 }} />
      <YAxis tick={{ fill: '#a1a1aa', fontSize: 10 }} width={36} />
      <Tooltip contentStyle={{ background: '#101014', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 6 }} />
      <Bar dataKey={artifact.yKey} radius={[4, 4, 0, 0]}>
        {artifact.data.map((_, index) => (
          <Cell key={`bar-${index}`} fill={COLORS[index % COLORS.length]} />
        ))}
      </Bar>
    </BarChart>
  );
}
