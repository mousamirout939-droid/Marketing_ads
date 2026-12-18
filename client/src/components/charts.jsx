import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { compact, money, num } from '../lib/app.js';

const AXIS = { fontSize: 11, fill: '#8b83a6' };
const grid = { stroke: 'rgba(110,100,150,.13)', vertical: false, strokeDasharray: '3 6' };

export function ChartTip({ active, payload, label, moneyKeys = [] }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-ink-900/[0.07] bg-white/95 px-3 py-2 text-[12px] shadow-lift backdrop-blur dark:border-white/10 dark:bg-[#1d1733]/95">
      <p className="mb-1 font-semibold">{label}</p>
      {payload.map((item) => (
        <p key={item.dataKey || item.name} className="flex items-center gap-2 text-ink-600 dark:text-[#b9b1d3]">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: item.color || item.fill }} />
          {item.name}:{' '}
          <span className="font-semibold text-ink-800 dark:text-white">
            {moneyKeys.includes(item.dataKey) ? money(item.value) : num(item.value)}
          </span>
        </p>
      ))}
    </div>
  );
}

export function TrendChart({ data, height = 280, series = [], stacked = false }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid {...grid} />
          <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} minTickGap={28} tickFormatter={(v) => (v || '').slice(5)} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v) => compact(v)} />
          <Tooltip content={<ChartTip moneyKeys={series.filter((s) => s.money).map((s) => s.key)} />} />
          {series.map((s) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={s.color}
              strokeWidth={2.2}
              fill={`url(#grad-${s.key})`}
              stackId={stacked ? '1' : undefined}
              dot={false}
              strokeDasharray={s.dashed ? '4 4' : undefined}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BarsChart({ data, height = 280, xKey = 'label', bars = [] }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 6, left: -18, bottom: 0 }} barGap={4}>
          <CartesianGrid {...grid} />
          <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={false} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v) => compact(v)} />
          <Tooltip cursor={{ fill: 'rgba(109,74,255,.05)' }} content={<ChartTip moneyKeys={bars.filter((b) => b.money).map((b) => b.key)} />} />
          {bars.map((bar) => (
            <Bar key={bar.key} dataKey={bar.key} name={bar.name} fill={bar.color} radius={[6, 6, 0, 0]} maxBarSize={38} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ChannelMix({ data, height = 240 }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="spend" nameKey="label" innerRadius="55%" outerRadius="82%" paddingAngle={3} strokeWidth={0}>
            {data.map((entry) => (
              <Cell key={entry.label} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip content={<ChartTip moneyKeys={['spend']} />} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 11, color: '#8b83a6' }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MiniLine({ data, dataKey = 'spend', color = '#6D4AFF', height = 46 }) {
  return (
    <div style={{ height }} aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function ForecastTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const forecast = row.kind === 'forecast';
  return (
    <div className="rounded-xl border border-ink-900/[0.07] bg-white/95 px-3 py-2 text-[12px] shadow-lift backdrop-blur dark:border-white/10 dark:bg-[#1d1733]/95">
      <p className="mb-1 font-semibold">
        {label} <span className="font-normal text-ink-500">{forecast ? '· forecast' : '· actual'}</span>
      </p>
      {forecast ? (
        <>
          <p className="text-ink-600 dark:text-[#b9b1d3]">Revenue: <span className="font-semibold text-ink-800 dark:text-white">{money(row.forecastRevenue)}</span></p>
          <p className="text-ink-600 dark:text-[#b9b1d3]">80% range: <span className="font-semibold text-ink-800 dark:text-white">{money(row.revenueLower)} – {money(row.revenueUpper)}</span></p>
          <p className="text-ink-600 dark:text-[#b9b1d3]">Spend: <span className="font-semibold text-ink-800 dark:text-white">{money(row.forecastSpend)}</span> · Leads: <span className="font-semibold text-ink-800 dark:text-white">{num(row.forecastLeads)}</span></p>
        </>
      ) : (
        <p className="text-ink-600 dark:text-[#b9b1d3]">Revenue: <span className="font-semibold text-ink-800 dark:text-white">{money(row.revenue)}</span> · Spend: <span className="font-semibold text-ink-800 dark:text-white">{money(row.spend)}</span></p>
      )}
    </div>
  );
}

/**
 * Actual revenue history (solid) against the forecast (dashed) with its 80%
 * confidence band. Rows carry `band: [lower, upper]` for forecast points and
 * null for history so Recharts draws a range area only over the forecast.
 */
export function ForecastChart({ data, height = 320 }) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
          <defs>
            <linearGradient id="forecast-band" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2ecb95" stopOpacity={0.22} />
              <stop offset="100%" stopColor="#2ecb95" stopOpacity={0.04} />
            </linearGradient>
          </defs>
          <CartesianGrid {...grid} />
          <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} minTickGap={30} tickFormatter={(v) => (v || '').slice(5)} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v) => compact(v)} />
          <Tooltip content={<ForecastTip />} />
          <Area type="monotone" dataKey="band" name="80% confidence band" stroke="none" fill="url(#forecast-band)" isAnimationActive={false} activeDot={false} connectNulls={false} />
          <Line type="monotone" dataKey="revenue" name="Actual revenue" stroke="#6D4AFF" strokeWidth={2.4} dot={false} connectNulls={false} isAnimationActive={false} />
          <Line type="monotone" dataKey="forecastRevenue" name="Forecast revenue" stroke="#2ecb95" strokeWidth={2.4} strokeDasharray="6 5" dot={false} connectNulls={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
