import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  ImagePlus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CARE_ACTIONS,
  createCareVisit,
  getCareVisits,
  getRolePermissions,
  getTodayIso,
  getTrees,
  getVolunteers,
  markCareVisitCompleted,
} from '../services/api.js';
import { useCampusMaps } from '../context/CampusMapsContext';
import type {
  AuthUser,
  CareAction,
  EnrichedCareVisit,
  TreeWithDetails,
  VisitScheduleStatus,
  VolunteerRecord,
} from '../types/models';
import {
  EmptyStateCard,
  ErrorStateCard,
  PageSkeleton,
} from '../components/StateFeedback';
import {
  VisitStatusLabel,
  formatDisplayDate,
} from '../components/StatusIndicator';
import { TreeImage } from '../components/TreeImage';

interface CareSchedulePageProps {
  user: AuthUser;
  onOpenTree: (treeId: number) => void;
}

type ScheduleFilter = 'All' | 'Overdue' | 'Pending' | 'Completed';

export function CareSchedulePage({ user, onOpenTree }: CareSchedulePageProps) {
  const { dataVersion } = useCampusMaps();
  const permissions = getRolePermissions(user.role);

  const [visits, setVisits] = useState<EnrichedCareVisit[]>([]);
  const [trees, setTrees] = useState<TreeWithDetails[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<ScheduleFilter>('All');
  const [activityFilter, setActivityFilter] = useState<CareAction | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // New Care Visit Form State
  const [selectedTreeId, setSelectedTreeId] = useState<string>('');
  const [date, setDate] = useState(getTodayIso());
  const [action, setAction] = useState<CareAction>('Watering');
  const [volunteerName, setVolunteerName] = useState(user.name);
  const [note, setNote] = useState('');
  const [markCompleted, setMarkCompleted] = useState(true);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [completingId, setCompletingId] = useState<number | null>(null);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [visitList, treeList, volunteerList] = await Promise.all([
        getCareVisits(),
        getTrees(),
        getVolunteers(),
      ]);
      setVisits(visitList);
      setTrees(treeList);
      setVolunteers(volunteerList);
      if (treeList.length > 0) {
        setSelectedTreeId((prev) => prev || String(treeList[0].id));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load care schedule.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule, dataVersion]);

  const counts = useMemo(() => {
    const completed = visits.filter(
      (v) => v.schedule_status === 'Completed'
    ).length;
    const pending = visits.filter((v) => v.schedule_status === 'Pending').length;
    const overdue = visits.filter((v) => v.schedule_status === 'Overdue').length;
    return {
      total: visits.length,
      completed,
      pending,
      overdue,
    };
  }, [visits]);

  const filteredVisits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visits.filter((visit) => {
      const matchesStatus =
        statusFilter === 'All' || visit.schedule_status === statusFilter;

      const matchesActivity =
        activityFilter === 'All' || visit.action === activityFilter;

      const matchesQuery =
        !q ||
        visit.tree_tag.toLowerCase().includes(q) ||
        visit.tree_species.toLowerCase().includes(q) ||
        visit.volunteer_name.toLowerCase().includes(q) ||
        visit.note.toLowerCase().includes(q);

      return matchesStatus && matchesActivity && matchesQuery;
    });
  }, [visits, statusFilter, activityFilter, searchQuery]);

  const overdueVisits = useMemo(
    () =>
      filteredVisits
        .filter((v) => v.schedule_status === 'Overdue')
        .sort((a, b) => (a.date > b.date ? 1 : -1)),
    [filteredVisits]
  );

  const upcomingVisits = useMemo(
    () =>
      filteredVisits
        .filter((v) => v.schedule_status === 'Pending')
        .sort((a, b) => (a.date > b.date ? 1 : -1)),
    [filteredVisits]
  );

  const completedVisits = useMemo(
    () =>
      filteredVisits
        .filter((v) => v.schedule_status === 'Completed')
        .sort((a, b) => (a.date < b.date ? 1 : -1)),
    [filteredVisits]
  );

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFormErrors((prev) => ({
        ...prev,
        photo: 'Please choose a JPG, PNG, or WebP photograph.',
      }));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setFormErrors((prev) => ({
        ...prev,
        photo: 'Photograph must be smaller than 4 MB.',
      }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
        setPhotoName(file.name);
        setFormErrors((prev) => ({ ...prev, photo: '' }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!selectedTreeId) errs.tree = 'Please select a tree.';
    if (!date) errs.date = 'Please select an activity date.';
    if (!volunteerName.trim()) {
      errs.volunteer = 'Please enter the volunteer or gardener name.';
    }
    if (!note.trim()) {
      errs.note = 'Please enter brief care activity notes.';
    }

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setSubmitting(true);
    setFormErrors({});
    try {
      await createCareVisit({
        tree_id: Number(selectedTreeId),
        date,
        action,
        volunteerName: volunteerName.trim(),
        note: note.trim(),
        markCompleted,
        photoDataUrl,
      });
      setVolunteerName(user.name);
      setNote('');
      setPhotoDataUrl(null);
      setPhotoName(null);
      setDate(getTodayIso());
      setMarkCompleted(true);
      setNotice('Care visit saved to the campus maintenance schedule.');
      await loadSchedule();
    } catch (err) {
      setFormErrors({
        general:
          err instanceof Error ? err.message : 'Unable to save care visit.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkDone = async (visitId: number) => {
    setCompletingId(visitId);
    try {
      await markCareVisitCompleted(visitId);
      setNotice('Care visit marked as Completed.');
      await loadSchedule();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update visit status.'
      );
    } finally {
      setCompletingId(null);
    }
  };

  if (loading) {
    return <PageSkeleton rows={6} />;
  }

  if (error) {
    return (
      <ErrorStateCard
        title="Unable to load campus care schedule"
        message={error}
        onRetry={loadSchedule}
      />
    );
  }

  const renderVisitTable = (
    rows: EnrichedCareVisit[],
    sectionTitle: string,
    sectionSubtitle: string,
    accentBorderClass: string,
    allowComplete: boolean
  ) => (
    <section
      className={`bg-white border ${accentBorderClass} rounded-xl overflow-hidden`}
    >
      <div className="px-6 py-4 border-b border-[#EAE6DC] flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#133123]">
            {sectionTitle}
          </h2>
          <p className="text-xs text-[#55635B] mt-0.5">{sectionSubtitle}</p>
        </div>
        <span className="font-mono text-xs text-[#55635B] tabular-nums">
          {rows.length} {rows.length === 1 ? 'visit' : 'visits'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#EAE6DC] bg-[#FAF8F4] text-xs font-semibold text-[#55635B]">
              <th className="py-3 px-6">Date</th>
              <th className="py-3 px-4">Tree ID</th>
              <th className="py-3 px-4">Species</th>
              <th className="py-3 px-4">Volunteer / Gardener</th>
              <th className="py-3 px-4">Activity</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Notes &amp; Photo</th>
              {allowComplete && permissions.canCompleteCareVisit && (
                <th className="py-3 px-6 text-right">Action</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE6DC] text-sm">
            {rows.map((visit) => (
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
                <td className="py-3.5 px-4 text-[#4C5C53] whitespace-nowrap">
                  {visit.volunteer_name}
                </td>
                <td className="py-3.5 px-4 font-medium text-[#2D6A4F] whitespace-nowrap">
                  {visit.action}
                </td>
                <td className="py-3.5 px-4 whitespace-nowrap">
                  <VisitStatusLabel
                    status={visit.schedule_status as VisitScheduleStatus}
                  />
                </td>
                <td className="py-3.5 px-4 text-[#55635B] min-w-[230px]">
                  <div className="flex items-center gap-3">
                    {visit.photo_path && (
                      <div className="h-9 w-11 rounded overflow-hidden border border-[#DCD6C8] shrink-0">
                        <TreeImage
                          src={visit.photo_path}
                          alt={`${visit.action} photo for ${visit.tree_tag}`}
                          label={visit.tree_tag}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <span>{visit.note}</span>
                  </div>
                </td>
                {allowComplete && permissions.canCompleteCareVisit && (
                  <td className="py-3.5 px-6 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={completingId === visit.id}
                      onClick={() => handleMarkDone(visit.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#1B4332] bg-[#E9F3EC] hover:bg-[#D8EBDD] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {completingId === visit.id ? 'Saving...' : 'Mark Done'}
                      </span>
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#133123] tracking-tight">
          Smart Care Schedule
        </h1>
        <p className="text-sm text-[#55635B] mt-1">
          Coordinate watering, fertilizing, pruning, health inspections, and
          pest inspections with clear separation of overdue, upcoming, and
          completed visits.
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E3DFD3] rounded-xl p-4">
          <p className="text-xs font-medium text-[#55635B]">Total Visits</p>
          <p className="font-mono text-2xl font-semibold text-[#133123] mt-1.5 tabular-nums">
            {counts.total}
          </p>
        </div>
        <div className="bg-white border border-[#FECACA] rounded-xl p-4">
          <p className="text-xs font-medium text-[#B91C1C]">
            Overdue Maintenance
          </p>
          <p className="font-mono text-2xl font-semibold text-[#B91C1C] mt-1.5 tabular-nums">
            {counts.overdue}
          </p>
        </div>
        <div className="bg-white border border-[#FDE68A] rounded-xl p-4">
          <p className="text-xs font-medium text-[#B45309]">
            Upcoming Scheduled
          </p>
          <p className="font-mono text-2xl font-semibold text-[#B45309] mt-1.5 tabular-nums">
            {counts.pending}
          </p>
        </div>
        <div className="bg-white border border-[#B7E4C7] rounded-xl p-4">
          <p className="text-xs font-medium text-[#1E6B43]">Completed Visits</p>
          <p className="font-mono text-2xl font-semibold text-[#1E6B43] mt-1.5 tabular-nums">
            {counts.completed}
          </p>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="bg-[#E9F3EC] border border-[#B7E4C7] rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#133123]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#1E6B43] shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 text-[#1B4332] hover:opacity-75 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Record New Care Visit Form */}
      <section className="bg-white border border-[#E3DFD3] rounded-xl p-6">
        <div className="flex items-center gap-2.5 pb-4 border-b border-[#EAE6DC]">
          <CalendarPlus className="h-5 w-5 text-[#1B4332]" aria-hidden="true" />
          <div>
            <h2 className="font-display text-lg font-semibold text-[#133123]">
              Record a New Care Visit
            </h2>
            <p className="text-xs text-[#55635B]">
              Attach an optional field photo — uploaded care photos are
              automatically archived in the tree&apos;s Growth Timeline.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {formErrors.general && (
            <p
              role="alert"
              className="text-sm text-[#B91C1C] font-medium flex items-center gap-1.5"
            >
              <AlertCircle className="h-4 w-4" />
              <span>{formErrors.general}</span>
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label
                htmlFor="visit-tree"
                className="block text-xs font-semibold text-[#4C5C53]"
              >
                Tree ID <span className="text-[#B91C1C]">*</span>
              </label>
              <select
                id="visit-tree"
                value={selectedTreeId}
                onChange={(e) => {
                  setSelectedTreeId(e.target.value);
                  setFormErrors((prev) => ({ ...prev, tree: '' }));
                }}
                className="mt-1.5 w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
              >
                {trees.map((tree) => (
                  <option key={tree.id} value={tree.id}>
                    {tree.tag} — {tree.species}
                  </option>
                ))}
              </select>
              {formErrors.tree && (
                <p role="alert" className="mt-1 text-xs text-[#B91C1C]">
                  {formErrors.tree}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="visit-date"
                className="block text-xs font-semibold text-[#4C5C53]"
              >
                Activity Date <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="visit-date"
                type="date"
                value={date}
                onChange={(e) => {
                  const next = e.target.value;
                  setDate(next);
                  setMarkCompleted(next <= getTodayIso());
                  setFormErrors((prev) => ({ ...prev, date: '' }));
                }}
                className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F] tabular-nums"
              />
              {formErrors.date && (
                <p role="alert" className="mt-1 text-xs text-[#B91C1C]">
                  {formErrors.date}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="visit-action"
                className="block text-xs font-semibold text-[#4C5C53]"
              >
                Activity Performed <span className="text-[#B91C1C]">*</span>
              </label>
              <select
                id="visit-action"
                value={action}
                onChange={(e) => setAction(e.target.value as CareAction)}
                className="mt-1.5 w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
              >
                {CARE_ACTIONS.map((act) => (
                  <option key={act} value={act}>
                    {act}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="visit-volunteer"
                className="block text-xs font-semibold text-[#4C5C53]"
              >
                Volunteer / Gardener Name <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="visit-volunteer"
                type="text"
                list="campus-volunteers"
                value={volunteerName}
                onChange={(e) => {
                  setVolunteerName(e.target.value);
                  setFormErrors((prev) => ({ ...prev, volunteer: '' }));
                }}
                placeholder="e.g., Ramesh Kumar"
                className="mt-1.5 w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
              />
              <datalist id="campus-volunteers">
                {volunteers.map((v) => (
                  <option key={v.id} value={v.name} />
                ))}
              </datalist>
              {formErrors.volunteer && (
                <p role="alert" className="mt-1 text-xs text-[#B91C1C]">
                  {formErrors.volunteer}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-8">
              <label
                htmlFor="visit-note"
                className="block text-xs font-semibold text-[#4C5C53]"
              >
                Notes <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="visit-note"
                type="text"
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setFormErrors((prev) => ({ ...prev, note: '' }));
                }}
                placeholder="e.g., Applied 15L basin watering, checked underside of leaves for scale pests."
                className="mt-1.5 w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
              />
              {formErrors.note && (
                <p role="alert" className="mt-1 text-xs text-[#B91C1C]">
                  {formErrors.note}
                </p>
              )}
            </div>

            <div className="lg:col-span-4">
              <span className="block text-xs font-semibold text-[#4C5C53]">
                Optional Field Photograph
              </span>
              {photoDataUrl ? (
                <div className="mt-1.5 flex items-center justify-between gap-2 px-3 py-1.5 bg-[#E9F3EC] border border-[#B7E4C7] rounded-lg text-xs text-[#133123]">
                  <span className="truncate">{photoName || 'Photo ready'}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoDataUrl(null);
                      setPhotoName(null);
                    }}
                    className="text-[#B91C1C] hover:opacity-75 cursor-pointer"
                    aria-label="Remove attached photo"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <label className="mt-1.5 w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#1B4332] bg-[#FAF8F4] hover:bg-[#F2EFE7] border border-dashed border-[#C7C0B0] rounded-lg cursor-pointer">
                  <ImagePlus className="h-4 w-4" />
                  <span>Attach JPG / PNG photo</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </label>
              )}
              {formErrors.photo && (
                <p role="alert" className="mt-1 text-xs text-[#B91C1C]">
                  {formErrors.photo}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#EAE6DC]">
            <label className="inline-flex items-center gap-2 text-sm text-[#4C5C53] cursor-pointer">
              <input
                type="checkbox"
                checked={markCompleted}
                onChange={(e) => setMarkCompleted(e.target.checked)}
                className="h-4 w-4 rounded accent-[#1B4332]"
              />
              <span>
                Mark visit as Completed (uncheck to schedule as Upcoming/Pending)
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting || trees.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Saving Visit...' : 'Save Care Visit'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Filter Toolbar */}
      <div className="bg-white border border-[#E3DFD3] rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search
              className="h-4 w-4 text-[#64736A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tag, species, volunteer, or notes..."
              aria-label="Search care visits"
              className="w-full pl-10 pr-8 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64736A] hover:text-[#18241E] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by activity type"
            value={activityFilter}
            onChange={(e) =>
              setActivityFilter(e.target.value as CareAction | 'All')
            }
            className="px-3 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
          >
            <option value="All">All 5 Activities</option>
            {CARE_ACTIONS.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>
        </div>

        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F6F4EE] border border-[#E3DFD3] rounded-lg"
          role="group"
          aria-label="Filter visits by schedule status"
        >
          {(
            [
              { id: 'All', label: 'All', count: counts.total },
              { id: 'Overdue', label: 'Overdue', count: counts.overdue },
              { id: 'Pending', label: 'Upcoming', count: counts.pending },
              { id: 'Completed', label: 'Completed', count: counts.completed },
            ] as { id: ScheduleFilter; label: string; count: number }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white text-[#133123] shadow-xs border border-[#DCD6C8]'
                  : 'text-[#55635B] hover:text-[#133123]'
              }`}
            >
              <span>{tab.label}</span>
              <span className="ml-1.5 font-mono text-[11px] opacity-75 tabular-nums">
                ({tab.count})
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Clearly Separated Sections: Overdue, Upcoming, Completed */}
      {filteredVisits.length === 0 ? (
        <EmptyStateCard
          title="No care visits match your filters"
          description="Clear the search query or switch the status and activity filters to inspect all overdue, upcoming, and completed maintenance visits."
          actionLabel="Reset Filters"
          onAction={() => {
            setStatusFilter('All');
            setActivityFilter('All');
            setSearchQuery('');
          }}
        />
      ) : (
        <div className="space-y-6">
          {overdueVisits.length > 0 &&
            renderVisitTable(
              overdueVisits,
              'Overdue Maintenance Tasks',
              'Past-due care activities requiring prompt follow-up. Overdue visits raise alerts without auto-marking trees dead.',
              'border-[#FECACA]',
              true
            )}

          {upcomingVisits.length > 0 &&
            renderVisitTable(
              upcomingVisits,
              'Upcoming Maintenance Schedule',
              'Planned watering, fertilizing, pruning, health inspection, and pest inspection visits.',
              'border-[#E3DFD3]',
              true
            )}

          {completedVisits.length > 0 &&
            renderVisitTable(
              completedVisits,
              'Completed Care Visits',
              'Verified historical maintenance logs recorded by campus gardeners and eco-club volunteers.',
              'border-[#E3DFD3]',
              false
            )}
        </div>
      )}
    </div>
  );
}
