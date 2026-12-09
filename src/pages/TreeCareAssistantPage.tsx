import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Droplets,
  Info,
  Leaf,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  createCareVisit,
  getCareSuggestion,
  getTodayIso,
  getTrees,
} from '../services/api.js';
import { useCampusMaps } from '../context/CampusMapsContext';
import type {
  AuthUser,
  TreeCareSuggestion,
  TreeWithDetails,
} from '../types/models';
import {
  EmptyStateCard,
  ErrorStateCard,
  PageSkeleton,
} from '../components/StateFeedback';
import {
  TreeStatusLabel,
  formatDisplayDate,
} from '../components/StatusIndicator';
import { TreeImage } from '../components/TreeImage';

interface TreeCareAssistantPageProps {
  user: AuthUser;
  initialTreeId?: number | null;
  onOpenTree: (treeId: number) => void;
  onGoToSchedule: () => void;
}

export function TreeCareAssistantPage({
  user,
  initialTreeId,
  onOpenTree,
  onGoToSchedule,
}: TreeCareAssistantPageProps) {
  const { dataVersion } = useCampusMaps();
  const [trees, setTrees] = useState<TreeWithDetails[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(
    initialTreeId || null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [suggestion, setSuggestion] = useState<TreeCareSuggestion | null>(null);
  const [loadingSuggestion, setLoadingSuggestion] = useState(false);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);

  const [scheduling, setScheduling] = useState(false);
  const [scheduledMessage, setScheduledMessage] = useState<string | null>(null);

  const loadTrees = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getTrees();
      setTrees(data);
      if (data.length > 0) {
        setSelectedId((prev) => {
          if (initialTreeId && data.some((t) => t.id === initialTreeId)) {
            return initialTreeId;
          }
          if (prev && data.some((t) => t.id === prev)) {
            return prev;
          }
          const priorityTree =
            data.find((t) => t.status === 'Critical') ||
            data.find((t) => t.status === 'Needs Attention');
          return priorityTree ? priorityTree.id : data[0].id;
        });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load trees for Care Assistant.'
      );
    } finally {
      setLoading(false);
    }
  }, [initialTreeId]);

  useEffect(() => {
    loadTrees();
  }, [loadTrees, dataVersion]);

  const filteredTrees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return trees;
    return trees.filter(
      (t) =>
        t.tag.toLowerCase().includes(q) ||
        t.species.toLowerCase().includes(q) ||
        t.location.toLowerCase().includes(q)
    );
  }, [trees, searchQuery]);

  const selectedTree = useMemo(
    () => trees.find((t) => t.id === selectedId) || trees[0] || null,
    [trees, selectedId]
  );

  const loadSuggestionForTree = useCallback(async (treeId: number) => {
    setLoadingSuggestion(true);
    setSuggestionError(null);
    try {
      const result = await getCareSuggestion(treeId);
      setSuggestion(result);
    } catch (err) {
      setSuggestionError(
        err instanceof Error
          ? err.message
          : 'Unable to generate care suggestions for this tree.'
      );
      setSuggestion(null);
    } finally {
      setLoadingSuggestion(false);
    }
  }, []);

  useEffect(() => {
    if (selectedTree) {
      loadSuggestionForTree(selectedTree.id);
    }
  }, [selectedTree, loadSuggestionForTree]);

  const handleScheduleRecommendation = async () => {
    if (!selectedTree || !suggestion) return;
    setScheduling(true);
    setScheduledMessage(null);
    try {
      const target = new Date();
      target.setDate(target.getDate() + 2);
      const isoDate = target.toISOString().slice(0, 10) || getTodayIso();

      await createCareVisit({
        tree_id: selectedTree.id,
        date: isoDate,
        action: suggestion.recommendedAction,
        volunteerName: user.name,
        note: suggestion.recommendedNote,
        markCompleted: false,
      });
      setScheduledMessage(
        `Scheduled "${suggestion.recommendedAction}" for ${selectedTree.tag} on ${formatDisplayDate(isoDate)}.`
      );
    } catch (err) {
      setSuggestionError(
        err instanceof Error ? err.message : 'Unable to schedule care task.'
      );
    } finally {
      setScheduling(false);
    }
  };

  if (loading) {
    return <PageSkeleton rows={5} />;
  }

  if (error) {
    return (
      <ErrorStateCard
        title="Unable to load Tree Care Assistant"
        message={error}
        onRetry={loadTrees}
      />
    );
  }

  const isRealAi = suggestion?.source === 'gemini';

  return (
    <div className="space-y-6">
      {/* Header + Transparent Source Disclosure */}
      <div className="space-y-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#133123] tracking-tight">
            {suggestion
              ? suggestion.sourceLabel
              : 'Tree Care Assistant'}
          </h1>
          <p className="text-sm text-[#55635B] mt-1">
            Select any registered GLA University tree to review tailored
            watering practices, species maintenance guidance, inspection
            recommendations, and early plant stress indicators.
          </p>
        </div>

        <div
          role="note"
          className={`rounded-xl p-4 flex items-start gap-3 border ${
            isRealAi
              ? 'bg-[#E9F3EC] border-[#B7E4C7]'
              : 'bg-[#FAF8F4] border-[#DCD6C8]'
          }`}
        >
          <Info
            className="h-5 w-5 text-[#2D6A4F] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="text-sm text-[#4C5C53]">
            {isRealAi ? (
              <>
                <span className="font-semibold text-[#133123]">
                  Live Horticulture Guidance:
                </span>{' '}
                Recommendations below are generated server-side using the tree&apos;s
                species, age, current health status, and recent maintenance
                history. Always verify physical soil and bark condition on site.
              </>
            ) : (
              <>
                <span className="font-semibold text-[#133123]">
                  Tree Care Assistant (Demo – mock responses, not real AI):
                </span>{' '}
                Recommendations shown on this page are generated from a
                structured local horticulture knowledge base rather than a live
                AI model.
              </>
            )}
          </div>
        </div>
      </div>

      {trees.length === 0 ? (
        <EmptyStateCard
          title="No trees available"
          description="Register at least one campus tree to view tailored care guidance."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Tree Selector List */}
          <aside className="lg:col-span-4 bg-white border border-[#E3DFD3] rounded-xl overflow-hidden">
            <div className="p-4 border-b border-[#EAE6DC]">
              <h2 className="font-display text-base font-semibold text-[#133123]">
                Select a Campus Tree
              </h2>
              <div className="relative mt-3">
                <Search
                  className="h-4 w-4 text-[#64736A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by tag or species..."
                  aria-label="Filter trees in Care Assistant"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
                />
              </div>
            </div>

            {filteredTrees.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#55635B]">
                No trees match &quot;{searchQuery}&quot;.
              </div>
            ) : (
              <div className="divide-y divide-[#EAE6DC] max-h-[580px] overflow-y-auto">
                {filteredTrees.map((tree) => {
                  const active = selectedTree?.id === tree.id;
                  return (
                    <button
                      key={tree.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(tree.id);
                        setScheduledMessage(null);
                      }}
                      className={`w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#E9F3EC] text-[#133123]'
                          : 'hover:bg-[#FAF8F4]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm">
                          <span className="font-mono font-semibold text-[#133123] tabular-nums">
                            {tree.tag}
                          </span>
                          <span className="text-[#A8B3AC]" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-medium text-[#18241E] truncate">
                            {tree.species}
                          </span>
                        </div>
                        <p className="text-xs text-[#55635B] mt-0.5 truncate">
                          {tree.location}
                        </p>
                      </div>
                      <div className="shrink-0">
                        <TreeStatusLabel status={tree.status} />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Right Suggestions Output Panel */}
          {selectedTree && (
            <div className="lg:col-span-8 space-y-6">
              {/* Selected Tree Context Card */}
              <section className="bg-white border border-[#E3DFD3] rounded-xl p-6 flex flex-col sm:flex-row gap-5 items-start sm:items-center justify-between">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="h-28 w-36 rounded-xl overflow-hidden border border-[#EAE6DC] shrink-0">
                    <TreeImage
                      src={selectedTree.photo?.path}
                      alt={selectedTree.species}
                      label={selectedTree.tag}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#55635B]">
                      <span className="font-mono font-semibold text-[#133123] tabular-nums">
                        {selectedTree.tag}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedTree.location}</span>
                      {suggestion && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#1B4332]">
                            {suggestion.urgencyLabel}
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="font-display text-xl font-bold text-[#133123] mt-1">
                      {selectedTree.species}
                    </h2>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#55635B]">
                      <TreeStatusLabel status={selectedTree.status} />
                      <span aria-hidden="true">·</span>
                      <span>
                        Last care visit:{' '}
                        <span className="font-mono tabular-nums">
                          {formatDisplayDate(selectedTree.lastVisitDate)}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenTree(selectedTree.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B4332] bg-[#F6F4EE] hover:bg-[#EAE6DC] border border-[#DCD6C8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Open Tree Passport</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </section>

              {/* Guidance Body */}
              {loadingSuggestion ? (
                <div className="bg-white border border-[#E3DFD3] rounded-xl p-10 flex flex-col items-center justify-center text-center gap-3">
                  <Loader2 className="h-6 w-6 text-[#2D6A4F] animate-spin" />
                  <p className="text-sm font-medium text-[#133123]">
                    Preparing tailored horticulture guidance for {selectedTree.tag}...
                  </p>
                </div>
              ) : suggestionError ? (
                <ErrorStateCard
                  title="Could not load care guidance"
                  message={suggestionError}
                  onRetry={() => loadSuggestionForTree(selectedTree.id)}
                />
              ) : suggestion ? (
                <section className="bg-white border border-[#E3DFD3] rounded-xl p-6 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#EAE6DC]">
                    <div className="flex items-center gap-2">
                      <Sparkles
                        className="h-4 w-4 text-[#2D6A4F]"
                        aria-hidden="true"
                      />
                      <h3 className="font-display text-lg font-semibold text-[#133123]">
                        Tailored Care Plan
                      </h3>
                    </div>
                    <span className="text-xs font-medium text-[#55635B]">
                      {suggestion.source === 'gemini'
                        ? 'AI-Assisted Horticulture Guidance'
                        : 'Demo – mock responses, not real AI'}
                    </span>
                  </div>

                  <p className="text-sm text-[#4C5C53] leading-relaxed">
                    <strong className="text-[#18241E]">Species profile:</strong>{' '}
                    {suggestion.speciesProfile}
                  </p>

                  {/* Watering Practices */}
                  <div className="p-4 rounded-xl bg-[#FAF8F4] border border-[#EAE6DC]">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#133123]">
                      <Droplets
                        className="h-4 w-4 text-[#2D6A4F]"
                        aria-hidden="true"
                      />
                      <span>Watering Practices</span>
                    </div>
                    <p className="text-sm text-[#4C5C53] mt-2 leading-relaxed">
                      {suggestion.wateringAdvice}
                    </p>
                  </div>

                  {/* Species Maintenance Guidance & Inspection Recommendations */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#133123]">
                        <Leaf
                          className="h-4 w-4 text-[#2D6A4F]"
                          aria-hidden="true"
                        />
                        <span>Species Maintenance Guidance</span>
                      </div>
                      <ul className="mt-3 space-y-2 text-sm text-[#4C5C53] list-disc pl-5">
                        {suggestion.careTips.map((tip, index) => (
                          <li key={index} className="leading-relaxed">
                            {tip}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#133123]">
                        <ClipboardList
                          className="h-4 w-4 text-[#2D6A4F]"
                          aria-hidden="true"
                        />
                        <span>Inspection Recommendations</span>
                      </div>
                      <ul className="mt-3 space-y-2 text-sm text-[#4C5C53] list-disc pl-5">
                        {suggestion.inspectionReminders.map((reminder, index) => (
                          <li key={index} className="leading-relaxed">
                            {reminder}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Common Signs of Plant Stress */}
                  {suggestion.stressSigns.length > 0 && (
                    <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#92400E]">
                        <AlertTriangle
                          className="h-4 w-4 text-[#D97706]"
                          aria-hidden="true"
                        />
                        <span>Common Signs of Plant Stress to Watch For</span>
                      </div>
                      <ul className="mt-2.5 space-y-1.5 text-sm text-[#78350F] list-disc pl-5">
                        {suggestion.stressSigns.map((sign, index) => (
                          <li key={index} className="leading-relaxed">
                            {sign}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Action Footer: Schedule Recommended Task */}
                  <div className="pt-5 border-t border-[#EAE6DC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="text-xs text-[#55635B]">
                      Recommended next maintenance task:{' '}
                      <span className="font-semibold text-[#133123]">
                        {suggestion.recommendedAction}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={scheduling}
                      onClick={handleScheduleRecommendation}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                    >
                      <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {scheduling
                          ? 'Scheduling...'
                          : `Schedule ${suggestion.recommendedAction}`}
                      </span>
                    </button>
                  </div>

                  {scheduledMessage && (
                    <div
                      role="status"
                      className="p-3.5 rounded-lg bg-[#E9F3EC] border border-[#B7E4C7] flex flex-wrap items-center justify-between gap-3 text-sm text-[#133123]"
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-[#1E6B43] shrink-0" />
                        <span>{scheduledMessage}</span>
                      </div>
                      <button
                        type="button"
                        onClick={onGoToSchedule}
                        className="text-xs font-semibold text-[#1B4332] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        View in Care Schedule
                      </button>
                    </div>
                  )}
                </section>
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
