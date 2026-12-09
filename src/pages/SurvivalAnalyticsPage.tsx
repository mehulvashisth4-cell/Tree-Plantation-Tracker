import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Info,
  TreeDeciduous,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getSurvivalAnalytics } from '../services/api.js';
import type { SurvivalAnalyticsData } from '../types/models';
import { ErrorStateCard, PageSkeleton } from '../components/StateFeedback';
import {
  TreeStatusLabel,
  formatDisplayDate,
} from '../components/StatusIndicator';

interface SurvivalAnalyticsPageProps {
  onOpenTree: (treeId: number) => void;
}

export function SurvivalAnalyticsPage({
  onOpenTree,
}: SurvivalAnalyticsPageProps) {
  const [data, setData] = useState<SurvivalAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getSurvivalAnalytics();
      setData(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load survival analytics.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (loading) {
    return <PageSkeleton rows={5} />;
  }

  if (error || !data) {
    return (
      <ErrorStateCard
        title="Survival analytics unavailable"
        message={error || 'Could not compute plantation survival metrics.'}
        onRetry={loadAnalytics}
      />
    );
  }

  const cohortChartData = data.cohorts.map((c) => ({
    label: `${c.periodDays}-Day Cohort`,
    survivalRate: c.survivalRate ?? 0,
    surviving: c.survivingTrees,
    dead: c.deadTrees,
    eligible: c.eligibleTrees,
  }));

  const statusPieData = [
    { name: 'Healthy', value: data.statusCounts.Healthy, color: '#1E6B43' },
    {
      name: 'Needs Attention',
      value: data.statusCounts['Needs Attention'],
      color: '#D97706',
    },
    { name: 'Critical', value: data.statusCounts.Critical, color: '#EA580C' },
    { name: 'Dead', value: data.statusCounts.Dead, color: '#B91C1C' },
  ];

  const speciesChartData = data.speciesSurvival.map((sp) => ({
    name: sp.shortName,
    survivalRate: sp.survivalRate,
    surviving: sp.surviving,
    dead: sp.dead,
    total: sp.total,
  }));

  const zoneChartData = data.zoneBreakdown.map((z) => ({
    zone: z.category,
    Healthy: z.healthy,
    'At Risk': Math.max(0, z.surviving - z.healthy),
    Dead: z.dead,
    survivalRate: z.survivalRate,
  }));

  return (
    <div className="space-y-7">
      {/* Header & Reporting Date */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#133123] tracking-tight">
            Tree Survival Analytics
          </h1>
          <p className="text-sm text-[#55635B] mt-1">
            Cohort-accurate measurement of campus plantation survival over 30,
            90, and 180-day milestones, species resilience, zone performance,
            and maintenance trends.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-[#E3DFD3] rounded-lg text-xs text-[#4C5C53] shrink-0">
          <Calendar className="h-3.5 w-3.5 text-[#2D6A4F]" />
          <span>Reporting Date:</span>
          <strong className="font-mono text-[#133123] tabular-nums">
            {formatDisplayDate(data.reportingDate)}
          </strong>
        </div>
      </div>

      {/* Methodology & Formula Transparency Banner */}
      <div className="bg-white border border-[#DCD6C8] rounded-xl p-4 sm:p-5 flex items-start gap-3">
        <Info className="h-5 w-5 text-[#2D6A4F] shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-[#4C5C53] space-y-1">
          <p className="font-semibold text-[#133123]">
            Cohort Survival Formula: Survival Rate = (Surviving Eligible Trees /
            Total Eligible Trees Planted) × 100
          </p>
          <p>
            Surviving trees include <strong>Healthy</strong>,{' '}
            <strong>Needs Attention</strong>, and <strong>Critical</strong>{' '}
            trees. For each 30, 90, and 180-day horizon, only trees planted on
            or before the cohort cutoff date are included; younger saplings are
            explicitly excluded from the denominator so rates stay accurate.
          </p>
        </div>
      </div>

      {/* Top 4 Core Survival KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E3DFD3] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#55635B]">
              Total Trees Planted
            </span>
            <TreeDeciduous className="h-4 w-4 text-[#1B4332]" />
          </div>
          <p className="font-mono text-3xl font-bold text-[#133123] mt-3 tabular-nums">
            {data.totalPlanted}
          </p>
          <p className="text-xs text-[#64736A] mt-1">
            All tagged records in campus register
          </p>
        </div>

        <div className="bg-white border border-[#E3DFD3] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#55635B]">
              Surviving Trees
            </span>
            <CheckCircle2 className="h-4 w-4 text-[#1E6B43]" />
          </div>
          <p className="font-mono text-3xl font-bold text-[#1E6B43] mt-3 tabular-nums">
            {data.survivingTrees}
          </p>
          <p className="text-xs text-[#64736A] mt-1">
            {data.statusCounts.Healthy} Healthy ·{' '}
            {data.statusCounts['Needs Attention']} Attention ·{' '}
            {data.statusCounts.Critical} Critical
          </p>
        </div>

        <div className="bg-white border border-[#E3DFD3] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#55635B]">
              Dead Trees
            </span>
            <XCircle className="h-4 w-4 text-[#B91C1C]" />
          </div>
          <p className="font-mono text-3xl font-bold text-[#B91C1C] mt-3 tabular-nums">
            {data.deadTrees}
          </p>
          <p className="text-xs text-[#64736A] mt-1">
            Verified field mortality only
          </p>
        </div>

        <div className="bg-white border border-[#E3DFD3] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#55635B]">
              Overall Survival Rate
            </span>
            <TrendingUp className="h-4 w-4 text-[#1B4332]" />
          </div>
          <p className="font-mono text-3xl font-bold text-[#133123] mt-3 tabular-nums">
            {data.overallSurvivalRate}%
          </p>
          <p className="text-xs text-[#64736A] mt-1">
            ({data.survivingTrees} / {data.totalPlanted}) × 100
          </p>
        </div>
      </section>

      {/* 30 / 90 / 180-Day Cohort Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {data.cohorts.map((cohort) => (
          <div
            key={cohort.periodDays}
            className="bg-white border border-[#E3DFD3] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#2D6A4F] uppercase tracking-wide">
                  {cohort.periodDays}-Day Milestone
                </p>
                <h2 className="font-display text-lg font-bold text-[#133123] mt-0.5">
                  {cohort.label}
                </h2>
              </div>
              <span className="font-mono text-2xl font-bold text-[#133123] tabular-nums">
                {cohort.survivalRate !== null ? `${cohort.survivalRate}%` : '—'}
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-[#F1EEE6] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1B4332]"
                style={{ width: `${cohort.survivalRate ?? 0}%` }}
              />
            </div>

            <dl className="grid grid-cols-2 gap-y-2 gap-x-3 text-xs pt-2 border-t border-[#EAE6DC]">
              <div>
                <dt className="text-[#64736A]">Planted on/before</dt>
                <dd className="font-mono font-medium text-[#18241E] tabular-nums mt-0.5">
                  {formatDisplayDate(cohort.cutoffDate)}
                </dd>
              </div>
              <div>
                <dt className="text-[#64736A]">Eligible Cohort</dt>
                <dd className="font-mono font-semibold text-[#133123] tabular-nums mt-0.5">
                  {cohort.eligibleTrees} trees
                </dd>
              </div>
              <div>
                <dt className="text-[#64736A]">Surviving / Dead</dt>
                <dd className="font-mono font-medium text-[#1E6B43] tabular-nums mt-0.5">
                  {cohort.survivingTrees} alive ·{' '}
                  <span className="text-[#B91C1C]">{cohort.deadTrees} dead</span>
                </dd>
              </div>
              <div>
                <dt className="text-[#64736A]">Excluded (Too Young)</dt>
                <dd className="font-mono text-[#55635B] tabular-nums mt-0.5">
                  {cohort.excludedTooYoung} saplings
                </dd>
              </div>
            </dl>
          </div>
        ))}
      </section>

      {/* Graphs Row 1: Cohort Survival Rate Bar + 4-Tier Health Donut */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E3DFD3] rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold text-[#133123]">
            30, 90 &amp; 180-Day Cohort Survival Graph
          </h2>
          <p className="text-xs text-[#55635B] mt-1">
            Percentage of eligible planted trees surviving across monitoring
            horizons.
          </p>
          <div className="h-64 w-full mt-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={cohortChartData}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#EAE6DC"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#18241E', fontSize: 12 }}
                  axisLine={{ stroke: '#DCD6C8' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fill: '#55635B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => [`${value}%`, 'Survival Rate']}
                  contentStyle={{
                    borderRadius: '0.5rem',
                    border: '1px solid #DCD6C8',
                    fontSize: '0.8rem',
                  }}
                />
                <Bar
                  dataKey="survivalRate"
                  name="Survival Rate"
                  fill="#1B4332"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={68}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E3DFD3] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#133123]">
              Health Tier Breakdown
            </h2>
            <p className="text-xs text-[#55635B] mt-1">
              Distribution of all {data.totalPlanted} registered campus trees.
            </p>
          </div>
          <div className="h-56 w-full mt-3 relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusPieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={84}
                  paddingAngle={3}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                >
                  {statusPieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    `${value} trees`,
                    String(name),
                  ]}
                  contentStyle={{
                    borderRadius: '0.5rem',
                    border: '1px solid #DCD6C8',
                    fontSize: '0.8rem',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-2xl font-bold text-[#133123] tabular-nums">
                {data.overallSurvivalRate}%
              </span>
              <span className="text-[11px] text-[#55635B]">Surviving</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[#EAE6DC]">
            {statusPieData.map((s) => (
              <div
                key={s.name}
                className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded bg-[#FAF8F4]"
              >
                <span className="inline-flex items-center gap-1.5 text-[#4C5C53]">
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: s.color }}
                  />
                  <span>{s.name}</span>
                </span>
                <span className="font-mono font-semibold text-[#133123] tabular-nums">
                  {s.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Graphs Row 2: 6-Month Maintenance & Plantation Trend Area Graph + Campus Zone Stacked Bar Graph */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E3DFD3] rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold text-[#133123]">
            6-Month Care Activity &amp; Plantation Trend
          </h2>
          <p className="text-xs text-[#55635B] mt-1">
            Monthly completed maintenance visits compared with newly planted
            campus saplings.
          </p>
          <div className="h-64 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data.monthlyActivity}
                margin={{ top: 10, right: 16, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="visitsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1B4332" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1B4332" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="plantedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#52B788" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#52B788" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#EAE6DC"
                />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#55635B', fontSize: 11 }}
                  axisLine={{ stroke: '#DCD6C8' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#55635B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '0.5rem',
                    border: '1px solid #DCD6C8',
                    fontSize: '0.8rem',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="visits"
                  name="Care Visits"
                  stroke="#1B4332"
                  strokeWidth={2.5}
                  fill="url(#visitsFill)"
                />
                <Area
                  type="monotone"
                  dataKey="planted"
                  name="Trees Planted"
                  stroke="#52B788"
                  strokeWidth={2.5}
                  fill="url(#plantedFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E3DFD3] rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold text-[#133123]">
            Campus Zone Health Graph
          </h2>
          <p className="text-xs text-[#55635B] mt-1">
            Healthy, at-risk, and dead trees compared across GLA University
            plantation zones.
          </p>
          <div className="h-64 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={zoneChartData}
                margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#EAE6DC"
                />
                <XAxis
                  dataKey="zone"
                  tick={{ fill: '#18241E', fontSize: 11 }}
                  axisLine={{ stroke: '#DCD6C8' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#55635B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '0.5rem',
                    border: '1px solid #DCD6C8',
                    fontSize: '0.8rem',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="Healthy"
                  stackId="a"
                  fill="#1E6B43"
                  radius={[0, 0, 0, 0]}
                  maxBarSize={42}
                />
                <Bar
                  dataKey="At Risk"
                  stackId="a"
                  fill="#D97706"
                  radius={[0, 0, 0, 0]}
                  maxBarSize={42}
                />
                <Bar
                  dataKey="Dead"
                  stackId="a"
                  fill="#B91C1C"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Graphs Row 3: Species Survival Horizontal Bar Graph + Species Table */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-[#E3DFD3] rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold text-[#133123]">
            Species Survival Rate Graph
          </h2>
          <p className="text-xs text-[#55635B] mt-1">
            Visual comparison of survival percentages across every planted tree
            species on campus.
          </p>
          <div className="h-80 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={speciesChartData}
                layout="vertical"
                margin={{ top: 6, right: 24, left: 16, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  horizontal={false}
                  stroke="#EAE6DC"
                />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fill: '#55635B', fontSize: 11 }}
                  axisLine={{ stroke: '#DCD6C8' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={98}
                  tick={{ fill: '#18241E', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => [`${value}%`, 'Survival Rate']}
                  contentStyle={{
                    borderRadius: '0.5rem',
                    border: '1px solid #DCD6C8',
                    fontSize: '0.8rem',
                  }}
                />
                <Bar
                  dataKey="survivalRate"
                  name="Survival Rate"
                  fill="#2D6A4F"
                  radius={[0, 5, 5, 0]}
                  barSize={16}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-[#E3DFD3] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EAE6DC]">
            <h2 className="font-display text-lg font-semibold text-[#133123]">
              Species Performance Breakdown
            </h2>
            <p className="text-xs text-[#55635B] mt-0.5">
              Planted, surviving, and mortality counts per native species.
            </p>
          </div>
          <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="sticky top-0 bg-[#FAF8F4] z-10">
                <tr className="border-b border-[#EAE6DC] text-xs font-semibold text-[#55635B]">
                  <th className="py-3 px-6">Species</th>
                  <th className="py-3 px-3 text-right">Planted</th>
                  <th className="py-3 px-3 text-right">Alive</th>
                  <th className="py-3 px-3 text-right">Dead</th>
                  <th className="py-3 px-6 text-right">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE6DC]">
                {data.speciesSurvival.map((sp) => (
                  <tr key={sp.species} className="hover:bg-[#FAF8F4]">
                    <td className="py-3 px-6 font-medium text-[#18241E]">
                      {sp.species}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                      {sp.total}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#1E6B43] tabular-nums">
                      {sp.surviving}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#B91C1C] tabular-nums">
                      {sp.dead}
                    </td>
                    <td className="py-3 px-6 text-right font-mono text-xs font-semibold text-[#133123] tabular-nums">
                      {sp.survivalRate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* At-Risk Accountability List */}
      {data.atRiskTrees.length > 0 && (
        <section className="bg-white border border-[#E3DFD3] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EAE6DC] flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 text-[#B45309]" />
            <h2 className="font-display text-base font-semibold text-[#133123]">
              Active Risk Watchlist ({data.atRiskTrees.length} Trees)
            </h2>
          </div>
          <div className="divide-y divide-[#EAE6DC]">
            {data.atRiskTrees.map((tree) => (
              <button
                key={tree.tree_id}
                type="button"
                onClick={() => onOpenTree(tree.tree_id)}
                className="w-full px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF8F4] text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-mono font-bold text-[#133123] tabular-nums">
                      {tree.tag}
                    </span>
                    <span className="font-medium text-[#18241E]">
                      {tree.species}
                    </span>
                    <TreeStatusLabel status={tree.status} />
                  </div>
                  <p className="text-xs text-[#9A3412] mt-1">
                    {tree.reasonLabels.join(' · ')}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B4332] shrink-0">
                  <span>Review Tree</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
