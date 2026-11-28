"use client";

import { Bar, BarChart as RechartsBarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface BarSeries {
  key: string;
  label: string;
  color: string;
}

/** Simple categorical bar chart. `data` rows hold a `label` plus one number per series key. */
export function BarChart({ data, series, height = 260 }: {
  data: ({ label: string } & Record<string, string | number>)[];
  series: BarSeries[];
  height?: number;
}) {
  const summary = data.map((row) => `${row.label}: ${series.map((item) => `${item.label} ${row[item.key]}`).join(", ")}`).join("; ");
  return (
    <div role="img" aria-label={`Bar chart. ${summary}`}>
      <ResponsiveContainer width="100%" height={height}>
        <RechartsBarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} interval={0} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip cursor={{ fill: "#f4f4f5" }} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
          {series.map((item) => (
            <Bar key={item.key} dataKey={item.key} name={item.label} fill={item.color} radius={[4, 4, 0, 0]} maxBarSize={48} />
          ))}
        </RechartsBarChart>
      </ResponsiveContainer>
    </div>
  );
}
