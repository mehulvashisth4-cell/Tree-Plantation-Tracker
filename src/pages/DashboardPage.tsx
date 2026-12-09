import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  HeartPulse,
  Loader2,
  MapPin,
  PlusCircle,
  QrCode,
  Search,
  ShieldAlert,
  TreeDeciduous,
  TrendingUp,
  X,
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
import {
  CAMPUS_HERO_PHOTO,
  getDashboardSummary,
  getRolePermissions,
  getTreeById,
  getTrees,
  markCareVisitCompleted,
} from '../services/api.js';
import { useCampusMaps } from '../context/CampusMapsContext';
import type {
  AppPage,
  AuthUser,
  DashboardSummary,
  EnrichedCareVisit,
  TreeStatus,
  TreeWithDetails,
} from '../types/models';
import {
  EmptyStateCard,
  ErrorStateCard,
  PageSkeleton,
} from '../components/StateFeedback';
import {
  TreeStatusLabel,
  VisitStatusLabel,
  formatDisplayDate,
} from '../components/StatusIndicator';
import { TreeImage } from '../components/TreeImage';

interface DashboardPageProps {
  user: AuthUser;
  onNavigate: (page: AppPage) => void;
  onOpenTree: (treeId: number) => void;
  onOpenMapWithFilter: (status: TreeStatus | 'All') => void;
  onOpenPublicPassport: (tag: string) => void;
}

type DirectoryFilter = TreeStatus | 'All' | 'At Risk';

const DIRECTORY_FILTERS: DirectoryFilter[] = [
  'All',
  'Healthy',
  'Needs Attention',
  'Critical',
  'Dead',
  'At Risk',
];

export function DashboardPage({
  user,
  onNavigate,
  onOpenTree,
  onOpenMapWithFilter,
  onOpenPublicPassport,
}: DashboardPageProps) {
  const { campusAnchor, dataVersion } = useCampusMaps();
  const permissions = getRolePermissions(user.role);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [allTrees, setAllTrees] = useState<TreeWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<number | null>(null);

  // Interactive Trees Directory & Click-to-Review Dashboard State
  const [treeSearch, setTreeSearch] = useState('');
  const [treeStatusFilter, setTreeStatusFilter] =
    useState<DirectoryFilter>('All');
  const [selectedReviewTreeId, setSelectedReviewTreeId] = useState<
    number | null
  >(null);
  const [reviewDetail, setReviewDetail] = useState<{
    tree: TreeWithDetails;
    visits: EnrichedCareVisit[];
  } | null>(null);
  const [loadingReview, setLoadingReview] = useState(false);

  const loadDashboard = useCallback(async () => {
    setError(null);
    try {
      const [summaryData, treeList] = await Promise.all([
        getDashboardSummary(),
        getTrees(),
      ]);
      setSummary(summaryData);
      setAllTrees(treeList);
      if (treeList.length > 0) {
        setSelectedReviewTreeId((prev) =>
          prev && treeList.some((t) => t.id === prev) ? prev : treeList[0].id
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load dashboard summary.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, dataVersion]);

  useEffect(() => {
    if (selectedReviewTreeId === null) return;
    let active = true;
    setLoadingReview(true);
    getTreeById(selectedReviewTreeId)
      .then((res) => {
        if (active) setReviewDetail(res);
      })
      .catch(() => {
        if (active) setReviewDetail(null);
      })
      .finally(() => {
        if (active) setLoadingReview(false);
      });
    return () => {
      active = false;
    };
  }, [selectedReviewTreeId, dataVersion]);

  const handleCompleteTask = async (visitId: number) => {
    setCompletingId(visitId);
    try {
      await markCareVisitCompleted(visitId);
      await loadDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update care task.'
      );
    } finally {
      setCompletingId(null);
    }
  };

  const directoryCounts = useMemo(() => {
    return {
      All: allTrees.length,
      Healthy: allTrees.filter((t) => t.status === 'Healthy').length,
      'Needs Attention': allTrees.filter((t) => t.status === 'Needs Attention')
        .length,
      Critical: allTrees.filter((t) => t.status === 'Critical').length,
      Dead: allTrees.filter((t) => t.status === 'Dead').length,
      'At Risk': allTrees.filter((t) => t.alerts.length > 0).length,
    };
  }, [allTrees]);

  const filteredDirectoryTrees = useMemo(() => {
    const q = treeSearch.trim().toLowerCase();
    return allTrees.filter((tree) => {
      const matchesStatus =
        treeStatusFilter === 'All' ||
        (treeStatusFilter === 'At Risk'
          ? tree.alerts.length > 0
          : tree.status === treeStatusFilter);
      const matchesQuery =
        !q ||
        tree.tag.toLowerCase().includes(q) ||
        tree.species.toLowerCase().includes(q) ||
        tree.location.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [allTrees, treeSearch, treeStatusFilter]);

  if (loading) {
    return <PageSkeleton rows={5} />;
  }

  if (error || !summary) {
    return (
      <ErrorStateCard
        title="Could not load survival dashboard"
        message={error || 'No dashboard data available.'}
        onRetry={loadDashboard}
      />
    );
  }

  const cohortChartData = summary.cohorts.map((c) => ({
    name: `${c.periodDays} Days`,
    survivalRate: c.survivalRate ?? 0,
    eligible: c.eligibleTrees,
    surviving: c.survivingTrees,
    dead: c.deadTrees,
    excluded: c.excludedTooYoung,
  }));

  const statusDonutData = [
    { name: 'Healthy', value: summary.healthyTrees, color: '#1E6B43' },
    {
      name: 'Needs Attention',
      value: summary.needsAttentionTrees,
      color: '#D97706',
    },
    { name: 'Critical', value: summary.criticalTrees, color: '#EA580C' },
    { name: 'Dead', value: summary.deadTrees, color: '#B91C1C' },
  ];

  const zoneChartData = summary.zoneBreakdown.map((z) => ({
    zone: z.category,
    Healthy: z.healthy,
    'Needs Care / Dead': Math.max(0, z.trees - z.healthy),
  }));

  const kpiCards = [
    {
      label: 'Total Trees Registered',
      value: String(summary.totalTrees),
      detail: `${summary.survivingTrees} currently living`,
      icon: TreeDeciduous,
      iconTone: 'text-[#1B4332] bg-[#E9F3EC]',
      onClick: () => onOpenMapWithFilter('All'),
    },
    {
      label: 'Overall Survival Rate',
      value: `${summary.survivalRate}%`,
      detail: `As of ${formatDisplayDate(summary.reportingDate)}`,
      icon: TrendingUp,
      iconTone: 'text-[#1E6B43] bg-[#E9F3EC]',
      onClick: () => onNavigate('analytics'),
    },
    {
      label: 'Currently Healthy',
      value: String(summary.healthyTrees),
      detail: `${
        summary.totalTrees
          ? Math.round((summary.healthyTrees / summary.totalTrees) * 100)
          : 0
      }% of register`,
      icon: HeartPulse,
      iconTone: 'text-[#1E6B43] bg-[#E9F3EC]',
      onClick: () => onOpenMapWithFilter('Healthy'),
    },
    {
      label: 'Requiring Attention',
      value: String(summary.needsAttentionTrees),
      detail: 'Follow-up care scheduled',
      icon: AlertTriangle,
      iconTone: 'text-[#B45309] bg-[#FEF3C7]',
      onClick: () => onOpenMapWithFilter('Needs Attention'),
    },
    {
      label: 'Critical Trees',
      value: String(summary.criticalTrees),
      detail: 'Urgent intervention needed',
      icon: AlertOctagon,
      iconTone: 'text-[#C2410C] bg-[#FFEDD5]',
      onClick: () => onOpenMapWithFilter('Critical'),
    },
    {
      label: 'Dead Trees',
      value: String(summary.deadTrees),
      detail: 'Verified field losses',
      icon: XCircle,
      iconTone: 'text-[#B91C1C] bg-[#FEE2E2]',
      onClick: () => onOpenMapWithFilter('Dead'),
    },
    {
      label: 'Total Maintenance Visits',
      value: String(summary.totalCareVisits),
      detail: `${summary.completedVisits} done · ${summary.overdueVisits} overdue`,
      icon: ClipboardCheck,
      iconTone: 'text-[#1B4332] bg-[#E9F3EC]',
      onClick: () => onNavigate('care-schedule'),
    },
  ];

  return (
    <div className="space-y-7">
      {/* Environmental Monitoring Welcome Header */}
      <section className="relative overflow-hidden rounded-2xl border border-[#1B4332]/20 bg-[#1B4332] text-white">
        <div className="absolute inset-0">
          <TreeImage
            src={CAMPUS_HERO_PHOTO}
            alt="Green tree canopy across GLA University Mathura campus"
            label="Campus Canopy"
            className="w-full h-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#133123]/95 via-[#133123]/84 to-[#133123]/55" />
        </div>

        <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#B7E4C7] flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {campusAnchor?.displayName || 'GLA University, Mathura'} ·
                Campus Tree Survival &amp; Accountability Portal
              </span>
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white mt-2">
              Growing a Greener Campus
            </h1>
            <p className="text-sm sm:text-base text-[#DCE8E0] leading-relaxed mt-2.5">
              Keeping every planted sapling alive through cohort survival
              analytics, scannable Digital Tree Passports, dated growth
              timelines, and accountable maintenance visits.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/25 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              <span>Survival Analytics</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('map-list')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#133123] bg-white hover:bg-[#FAF8F4] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Campus Tree Map</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            {permissions.canCreateTree && (
              <button
                type="button"
                onClick={() => onNavigate('add-tree')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#2D6A4F] hover:bg-[#245740] border border-white/20 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                <span>Register Tree</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 7 Core Environmental Monitoring KPI Cards */}
      <section aria-label="Campus plantation survival metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3.5">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className="text-left bg-white border border-[#E3DFD3] hover:border-[#2D6A4F]/50 rounded-xl p-4 transition-colors group cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium text-[#55635B] leading-snug">
                    {card.label}
                  </span>
                  <div
                    className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${card.iconTone}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
                <div className="mt-3">
                  <p className="font-mono text-2xl font-bold text-[#133123] tabular-nums">
                    {card.value}
                  </p>
                  <p className="text-[11px] text-[#64736A] mt-1 group-hover:text-[#1B4332] transition-colors truncate">
                    {card.detail}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* UNIFIED TREES LIST & CLICK-TO-REVIEW DASHBOARD */}
      <section
        aria-label="Campus Trees Directory and Review Dashboard"
        className="bg-white border border-[#E3DFD3] rounded-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#EAE6DC] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#133123]">
              Campus Trees Directory &amp; Instant Review ({allTrees.length}{' '}
              Trees)
            </h2>
            <p className="text-xs text-[#55635B] mt-0.5">
              Click any tree in the list to review its photograph, survival
              condition, active alerts, and care history right here.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search
                className="h-4 w-4 text-[#64736A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={treeSearch}
                onChange={(e) => setTreeSearch(e.target.value)}
                placeholder="Search tag, species, location..."
                aria-label="Search trees in directory"
                className="w-full pl-9 pr-8 py-1.5 text-xs bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
              />
              {treeSearch && (
                <button
                  type="button"
                  onClick={() => setTreeSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[#64736A] hover:text-[#18241E] cursor-pointer"
                  aria-label="Clear tree search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('map-list')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1B4332] bg-[#E9F3EC] hover:bg-[#D8EBDD] rounded-lg whitespace-nowrap cursor-pointer"
            >
              <span>Open Map View</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Status Filter Bar */}
        <div className="px-6 py-2.5 bg-[#FAF8F4] border-b border-[#EAE6DC] flex flex-wrap items-center gap-1.5">
          {DIRECTORY_FILTERS.map((opt) => {
            const active = treeStatusFilter === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => setTreeStatusFilter(opt)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1B4332] text-white'
                    : 'bg-white text-[#4C5C53] border border-[#E3DFD3] hover:border-[#2D6A4F]/50'
                }`}
              >
                <span>{opt}</span>
                <span className="ml-1 font-mono text-[11px] opacity-80 tabular-nums">
                  ({directoryCounts[opt]})
                </span>
              </button>
            );
          })}
        </div>

        {/* Split Panel: Left Scrollable Trees List | Right Live Review Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#EAE6DC]">
          {/* Left: Clickable Trees List */}
          <div className="lg:col-span-7 max-h-[540px] overflow-y-auto divide-y divide-[#EAE6DC]">
            {filteredDirectoryTrees.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#55635B]">
                No trees match your filter.{' '}
                <button
                  type="button"
                  onClick={() => {
                    setTreeSearch('');
                    setTreeStatusFilter('All');
                  }}
                  className="font-semibold text-[#1B4332] hover:underline cursor-pointer"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              filteredDirectoryTrees.map((tree) => {
                const isSelected = selectedReviewTreeId === tree.id;
                return (
                  <button
                    key={tree.id}
                    type="button"
                    onClick={() => setSelectedReviewTreeId(tree.id)}
                    className={`w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#E9F3EC] border-l-4 border-l-[#1B4332]'
                        : 'hover:bg-[#FAF8F4] border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="h-14 w-18 rounded-xl overflow-hidden border border-[#DCD6C8] shrink-0 bg-[#E9F3EC]">
                        <TreeImage
                          src={tree.photo?.path}
                          alt={`${tree.species} (${tree.tag})`}
                          label={tree.tag}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono text-xs font-bold text-[#133123] tabular-nums">
                            {tree.tag}
                          </span>
                          <span className="text-sm font-semibold text-[#18241E] truncate">
                            {tree.species}
                          </span>
                        </div>
                        <p className="text-xs text-[#55635B] mt-0.5 flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 text-[#2D6A4F] shrink-0" />
                          <span className="truncate">{tree.location}</span>
                        </p>
                        <p className="font-mono text-[11px] text-[#78877E] mt-0.5 tabular-nums">
                          Planted {formatDisplayDate(tree.planted_on)} ·{' '}
                          {tree.ageDays}d old · {tree.visitCount}{' '}
                          {tree.visitCount === 1 ? 'visit' : 'visits'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <TreeStatusLabel status={tree.status} />
                      {tree.alertLabels.length > 0 && (
                        <span className="text-[10px] font-semibold text-[#C2410C] inline-flex items-center gap-0.5">
                          <AlertTriangle className="h-3 w-3" />
                          Alert
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Live Tree Review Panel */}
          <div className="lg:col-span-5 bg-[#FAF8F4]/70 p-5 sm:p-6 flex flex-col justify-between">
            {loadingReview ? (
              <div className="flex-1 flex flex-col items-center justify-center py-16 text-sm text-[#55635B] gap-2.5">
                <Loader2 className="h-6 w-6 text-[#2D6A4F] animate-spin" />
                <span>Loading tree review...</span>
              </div>
            ) : !reviewDetail ? (
              <div className="flex-1 flex flex-col items-center justify-center py-16 text-center text-sm text-[#55635B]">
                <TreeDeciduous className="h-8 w-8 text-[#2D6A4F] mb-2" />
                <p>Select any tree from the list to review its live record.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative h-52 rounded-xl overflow-hidden border border-[#DCD6C8] bg-[#E9F3EC]">
                  <TreeImage
                    src={reviewDetail.tree.photo?.path}
                    alt={`${reviewDetail.tree.species} (${reviewDetail.tree.tag})`}
                    label={reviewDetail.tree.tag}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 left-3 bg-[#133123]/85 text-white font-mono text-xs font-semibold px-2.5 py-1 rounded-md tabular-nums">
                    {reviewDetail.tree.tag}
                  </div>
                </div>

                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-lg font-bold text-[#133123] leading-snug">
                      {reviewDetail.tree.species}
                    </h3>
                    <TreeStatusLabel status={reviewDetail.tree.status} />
                  </div>
                  <p className="text-xs text-[#4C5C53] mt-1 flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#2D6A4F] shrink-0" />
                    <span>{reviewDetail.tree.location}</span>
                  </p>
                  <p className="text-xs font-mono text-[#64736A] mt-1 flex items-center gap-1.5 tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-[#2D6A4F] shrink-0" />
                    <span>
                      Planted {formatDisplayDate(reviewDetail.tree.planted_on)}{' '}
                      ({reviewDetail.tree.ageDays} days old)
                    </span>
                  </p>
                </div>

                {reviewDetail.tree.alertLabels.length > 0 && (
                  <div className="p-3 rounded-lg bg-[#FFF7ED] border border-[#FDBA74] text-xs text-[#9A3412] space-y-1">
                    <p className="font-semibold flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-[#EA580C]" />
                      <span>Active Review Alerts</span>
                    </p>
                    <p>{reviewDetail.tree.alertLabels.join(' · ')}</p>
                  </div>
                )}

                {/* Recent Care Visits Preview */}
                <div className="bg-white border border-[#E3DFD3] rounded-xl p-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#133123] pb-2 border-b border-[#EAE6DC]">
                    <span>Recent Care History</span>
                    <span className="font-mono text-[#64736A] tabular-nums">
                      {reviewDetail.visits.length} total
                    </span>
                  </div>
                  {reviewDetail.visits.length === 0 ? (
                    <p className="text-xs text-[#55635B] pt-2.5">
                      No maintenance visits logged yet.
                    </p>
                  ) : (
                    <ul className="mt-2.5 space-y-2">
                      {reviewDetail.visits.slice(0, 3).map((v) => (
                        <li
                          key={v.id}
                          className="text-xs flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-[#18241E]">
                              {v.action}{' '}
                              <span className="font-normal text-[#64736A]">
                                · {v.volunteer_name}
                              </span>
                            </p>
                            <p className="text-[#55635B] truncate">{v.note}</p>
                          </div>
                          <span className="font-mono text-[11px] text-[#64736A] shrink-0 tabular-nums">
                            {formatDisplayDate(v.date)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Review Actions */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenTree(reviewDetail.tree.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg transition-colors cursor-pointer"
                  >
                    <span>Full Review &amp; Timeline</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPublicPassport(reviewDetail.tree.tag)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#1B4332] bg-white hover:bg-[#E9F3EC] border border-[#DCD6C8] rounded-lg transition-colors cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>QR Tree Passport</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ANALYTICS GRAPHS ROW 1: Cohort Survival Rate + 4-Tier Health Distribution */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E3DFD3] rounded-xl p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#133123]">
                Tree Survival Rate by Cohort (30, 90 &amp; 180 Days)
              </h2>
              <p className="text-xs text-[#55635B] mt-1">
                Calculated only on eligible trees that reached each monitoring
                milestone by {formatDisplayDate(summary.reportingDate)}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B4332] hover:text-[#2D6A4F] whitespace-nowrap cursor-pointer"
            >
              <span>Full analytics</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="h-60 w-full mt-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={cohortChartData}
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#EAE6DC"
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#18241E', fontSize: 12, fontWeight: 500 }}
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
                  maxBarSize={56}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-4 mt-4 border-t border-[#EAE6DC]">
            {summary.cohorts.map((cohort) => (
              <div
                key={cohort.periodDays}
                className="p-3 rounded-lg bg-[#FAF8F4] border border-[#EAE6DC]"
              >
                <p className="text-[11px] font-semibold text-[#55635B]">
                  {cohort.label}
                </p>
                <p className="font-mono text-lg font-bold text-[#133123] mt-0.5 tabular-nums">
                  {cohort.survivalRate !== null
                    ? `${cohort.survivalRate}%`
                    : 'N/A'}
                </p>
                <p className="text-[11px] text-[#64736A] mt-0.5 tabular-nums">
                  {cohort.survivingTrees}/{cohort.eligibleTrees} eligible alive
                </p>
                <p className="text-[10px] text-[#78877E] mt-0.5 tabular-nums">
                  {cohort.excludedTooYoung} excluded (&lt;{cohort.periodDays}d)
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* 4-Category Health Status Overview Donut */}
        <div className="lg:col-span-5 bg-white border border-[#E3DFD3] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#133123]">
              Current Health Distribution
            </h2>
            <p className="text-xs text-[#55635B] mt-1">
              Live breakdown across Healthy, Needs Attention, Critical, and Dead
              categories.
            </p>
          </div>

          <div className="h-56 w-full mt-3 relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusDonutData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={86}
                  paddingAngle={3}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                >
                  {statusDonutData.map((entry) => (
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
                {summary.survivalRate}%
              </span>
              <span className="text-[11px] text-[#55635B]">Surviving</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-[#EAE6DC]">
            {statusDonutData.map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between text-xs px-2.5 py-2 rounded-lg bg-[#FAF8F4]"
              >
                <span className="inline-flex items-center gap-2 text-[#4C5C53]">
                  <span
                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.name}</span>
                </span>
                <span className="font-mono font-semibold text-[#133123] tabular-nums">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ANALYTICS GRAPHS ROW 2: 6-Month Maintenance & Plantation Trend + Zone Health Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E3DFD3] rounded-xl p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#133123]">
                6-Month Care Activity &amp; Plantation Trend
              </h2>
              <p className="text-xs text-[#55635B] mt-1">
                Monthly maintenance visits logged alongside newly planted campus
                trees.
              </p>
            </div>
          </div>
          <div className="h-60 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={summary.monthlyActivity}
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="dashVisitsFill"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor="#1B4332" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#1B4332" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient
                    id="dashPlantedFill"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor="#52B788" stopOpacity={0.3} />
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
                  strokeWidth={2.4}
                  fill="url(#dashVisitsFill)"
                />
                <Area
                  type="monotone"
                  dataKey="planted"
                  name="New Trees Planted"
                  stroke="#52B788"
                  strokeWidth={2.4}
                  fill="url(#dashPlantedFill)"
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
            Healthy vs attention-needed trees across Gardens, Academic Blocks,
            and Hostel Greens.
          </p>
          <div className="h-60 w-full mt-4">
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
                  stackId="zone"
                  fill="#1E6B43"
                  maxBarSize={44}
                />
                <Bar
                  dataKey="Needs Care / Dead"
                  stackId="zone"
                  fill="#D97706"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={44}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Trees Requiring Immediate Attention Warning Section */}
      <section
        aria-label="Trees requiring immediate attention"
        className="bg-white border border-[#E3DFD3] rounded-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#EAE6DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FFFBEB]/60">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0 mt-0.5">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-[#133123]">
                Trees Requiring Immediate Attention (
                {summary.attentionAlerts.length})
              </h2>
              <p className="text-xs text-[#55635B] mt-0.5">
                Highlights trees that are Critical, have overdue inspections,
                went 21+ days without care, or show declining health. Trees are
                never automatically marked Dead without physical verification.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('care-schedule')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B4332] hover:text-[#2D6A4F] whitespace-nowrap self-start sm:self-center cursor-pointer"
          >
            <span>Assign Care</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {summary.attentionAlerts.length === 0 ? (
          <div className="p-6 text-sm text-[#1E6B43] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              All living campus trees are on schedule with healthy inspection
              records.
            </span>
          </div>
        ) : (
          <div className="divide-y divide-[#EAE6DC]">
            {summary.attentionAlerts.map((alert) => (
              <div
                key={alert.tree_id}
                onClick={() => onOpenTree(alert.tree_id)}
                className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#FAF8F4] transition-colors cursor-pointer"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="font-mono text-sm font-bold text-[#133123] tabular-nums">
                      {alert.tag}
                    </span>
                    <span className="text-sm font-semibold text-[#18241E]">
                      {alert.species}
                    </span>
                    <span className="text-[#A8B3AC]" aria-hidden="true">
                      ·
                    </span>
                    <TreeStatusLabel status={alert.status} />
                  </div>
                  <p className="text-xs text-[#55635B] flex items-center gap-1.5">
                    <MapPin className="h-3 w-3 text-[#2D6A4F] shrink-0" />
                    <span>{alert.location}</span>
                    {alert.daysSinceCare !== null && (
                      <>
                        <span className="text-[#A8B3AC]">·</span>
                        <span className="font-mono tabular-nums">
                          {alert.daysSinceCare} days since last completed care
                        </span>
                      </>
                    )}
                  </p>
                  <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-[#9A3412]">
                    {alert.reasonLabels.map((reason, idx) => (
                      <li
                        key={idx}
                        className="inline-flex items-center gap-1 font-medium"
                      >
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenTree(alert.tree_id);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B4332] bg-[#E9F3EC] hover:bg-[#D8EBDD] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Inspect Tree</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Maintenance Tasks & Recent Tree Growth Updates */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-6 bg-white border border-[#E3DFD3] rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#EAE6DC] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#133123]">
                Upcoming Maintenance Tasks
              </h2>
              <p className="text-xs text-[#55635B] mt-0.5">
                Overdue and scheduled watering, pest inspections, and health
                checks.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('care-schedule')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B4332] hover:text-[#2D6A4F] whitespace-nowrap cursor-pointer"
            >
              <span>Manage care</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {summary.upcomingTasks.length === 0 ? (
            <div className="p-6">
              <EmptyStateCard
                title="All maintenance tasks completed"
                description="There are no pending or overdue visits right now."
                actionLabel="Schedule Care Visit"
                onAction={() => onNavigate('care-schedule')}
              />
            </div>
          ) : (
            <div className="divide-y divide-[#EAE6DC]">
              {summary.upcomingTasks.map((task) => (
                <div
                  key={task.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF8F4] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <button
                        type="button"
                        onClick={() => onOpenTree(task.tree_id)}
                        className="font-mono font-semibold text-[#133123] hover:text-[#2D6A4F] cursor-pointer tabular-nums"
                      >
                        {task.tree_tag}
                      </button>
                      <span className="text-[#A8B3AC]">·</span>
                      <span className="font-medium text-[#18241E]">
                        {task.action}
                      </span>
                      <VisitStatusLabel status={task.schedule_status} />
                    </div>
                    <p className="text-xs text-[#55635B] mt-1 line-clamp-1">
                      {task.note}
                    </p>
                    <p className="text-xs text-[#64736A] mt-1 flex items-center gap-1.5 tabular-nums">
                      <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                      <span>{formatDisplayDate(task.date)}</span>
                      <span>·</span>
                      <span>{task.volunteer_name}</span>
                    </p>
                  </div>

                  {permissions.canCompleteCareVisit && (
                    <button
                      type="button"
                      disabled={completingId === task.id}
                      onClick={() => handleCompleteTask(task.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1B4332] bg-[#E9F3EC] hover:bg-[#D8EBDD] rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {completingId === task.id ? 'Saving...' : 'Mark Done'}
                      </span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Tree Growth Updates */}
        <div className="xl:col-span-6 bg-white border border-[#E3DFD3] rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#EAE6DC] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#133123]">
                Recent Tree Growth Updates
              </h2>
              <p className="text-xs text-[#55635B] mt-0.5">
                Latest dated field photographs and verified health assessments.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('map-list')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B4332] hover:text-[#2D6A4F] whitespace-nowrap cursor-pointer"
            >
              <span>All trees</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {summary.recentGrowthUpdates.length === 0 ? (
            <div className="p-6 text-sm text-[#55635B]">
              No growth photographs or health updates logged yet.
            </div>
          ) : (
            <div className="divide-y divide-[#EAE6DC]">
              {summary.recentGrowthUpdates.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenTree(item.tree_id)}
                  className="w-full px-6 py-3.5 flex items-start justify-between gap-4 hover:bg-[#FAF8F4] transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {item.photo_path ? (
                      <div className="h-16 w-20 rounded-xl overflow-hidden border border-[#EAE6DC] shrink-0">
                        <TreeImage
                          src={item.photo_path}
                          alt={item.tree_species}
                          label={item.tree_tag}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="h-16 w-20 rounded-xl bg-[#F6F4EE] border border-[#EAE6DC] flex items-center justify-center text-[#2D6A4F] shrink-0">
                        {item.type === 'photo' ? (
                          <Camera className="h-5 w-5" />
                        ) : (
                          <Activity className="h-5 w-5" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-mono font-semibold text-[#133123] tabular-nums">
                          {item.tree_tag}
                        </span>
                        <span className="text-[#A8B3AC]">·</span>
                        <span className="font-semibold text-[#18241E]">
                          {item.title}
                        </span>
                      </div>
                      <p className="text-xs text-[#55635B] mt-1 line-clamp-2">
                        {item.detail}
                      </p>
                      <p className="font-mono text-[11px] text-[#78877E] mt-1 tabular-nums">
                        {formatDisplayDate(item.date)} · {item.tree_location}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <TreeStatusLabel status={item.status} />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recently Recorded Care Activities */}
      <section className="bg-white border border-[#E3DFD3] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EAE6DC] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#133123]">
              Recently Recorded Care Activities
            </h2>
            <p className="text-xs text-[#55635B] mt-0.5">
              Completed watering, fertilizing, pruning, health inspection, and
              pest inspection logs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('care-schedule')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B4332] hover:text-[#2D6A4F] whitespace-nowrap cursor-pointer"
          >
            <span>Full care log</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {summary.recentActivities.length === 0 ? (
          <div className="p-6">
            <EmptyStateCard
              title="No care visits logged yet"
              description="Record your first watering, pest inspection, or pruning activity."
              actionLabel="Record Care Visit"
              onAction={() => onNavigate('care-schedule')}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAE6DC] bg-[#FAF8F4] text-xs font-semibold text-[#55635B]">
                  <th className="py-3 px-6">Date</th>
                  <th className="py-3 px-4">Tree Tag</th>
                  <th className="py-3 px-4">Species</th>
                  <th className="py-3 px-4">Activity</th>
                  <th className="py-3 px-4">Volunteer / Gardener</th>
                  <th className="py-3 px-6">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE6DC] text-sm">
                {summary.recentActivities.map((visit) => (
                  <tr
                    key={visit.id}
                    className="hover:bg-[#FAF8F4] transition-colors"
                  >
                    <td className="py-3.5 px-6 font-mono text-xs text-[#4C5C53] whitespace-nowrap tabular-nums">
                      {formatDisplayDate(visit.date)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenTree(visit.tree_id)}
                        className="font-mono font-semibold text-[#1B4332] hover:underline cursor-pointer tabular-nums"
                      >
                        {visit.tree_tag}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-[#18241E] whitespace-nowrap">
                      {visit.tree_species}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#2D6A4F] whitespace-nowrap">
                      {visit.action}
                    </td>
                    <td className="py-3.5 px-4 text-[#4C5C53] whitespace-nowrap">
                      {visit.volunteer_name}
                    </td>
                    <td className="py-3.5 px-6 text-[#55635B] max-w-md truncate">
                      {visit.note}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
