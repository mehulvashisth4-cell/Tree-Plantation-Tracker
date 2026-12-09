import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CalendarPlus,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Columns2,
  Edit3,
  HeartPulse,
  ImagePlus,
  MapPin,
  Save,
  ShieldCheck,
  Sprout,
  Trash2,
  X,
} from 'lucide-react';
import {
  CAMPUS_LOCATIONS,
  CARE_ACTIONS,
  TREE_SPECIES_LIST,
  TREE_STATUSES,
  createCareVisit,
  deleteTree,
  getRolePermissions,
  getTodayIso,
  getTreeById,
  markCareVisitCompleted,
  updateTree,
} from '../services/api.js';
import { useCampusMaps } from '../context/CampusMapsContext';
import type {
  AuthUser,
  CareAction,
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
import { TreePassportCard } from '../components/TreePassportCard';

interface TreeDetailsPageProps {
  treeId: number;
  user: AuthUser;
  onBack: () => void;
  onOpenAssistantForTree: (treeId: number) => void;
  onOpenPublicPassport: (tag: string) => void;
  onDeleted: () => void;
}

interface TimelineEntry {
  id: string;
  date: string;
  kind: 'plantation' | 'photo' | 'health' | 'visit';
  title: string;
  subtitle: string;
  detail: string;
  status?: TreeStatus;
  photoPath?: string | null;
}

function diffDaysBetween(earlierIso: string, laterIso: string): number {
  const a = new Date(`${earlierIso}T00:00:00Z`).getTime();
  const b = new Date(`${laterIso}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function TreeDetailsPage({
  treeId,
  user,
  onBack,
  onOpenAssistantForTree,
  onOpenPublicPassport,
  onDeleted,
}: TreeDetailsPageProps) {
  const { places, dataVersion } = useCampusMaps();
  const permissions = getRolePermissions(user.role);

  const [tree, setTree] = useState<TreeWithDetails | null>(null);
  const [visits, setVisits] = useState<EnrichedCareVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Edit tree / health update state
  const [isEditing, setIsEditing] = useState(false);
  const [editSpecies, setEditSpecies] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editPlantedOn, setEditPlantedOn] = useState('');
  const [editStatus, setEditStatus] = useState<TreeStatus>('Healthy');
  const [editHealthNote, setEditHealthNote] = useState('');
  const [editPhotoUrl, setEditPhotoUrl] = useState<string | null>(null);
  const [editPhotoCaption, setEditPhotoCaption] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation (inline — no window.confirm)
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Add care visit state
  const [isAddingVisit, setIsAddingVisit] = useState(false);
  const [visitDate, setVisitDate] = useState(getTodayIso());
  const [visitAction, setVisitAction] = useState<CareAction>('Watering');
  const [visitVolunteer, setVisitVolunteer] = useState(user.name);
  const [visitNote, setVisitNote] = useState('');
  const [visitCompleted, setVisitCompleted] = useState(true);
  const [visitPhotoUrl, setVisitPhotoUrl] = useState<string | null>(null);
  const [visitError, setVisitError] = useState<string | null>(null);
  const [savingVisit, setSavingVisit] = useState(false);
  const [completingVisitId, setCompletingVisitId] = useState<number | null>(
    null
  );

  // Before / After Photo Comparison state
  const [beforePhotoIdx, setBeforePhotoIdx] = useState(0);
  const [afterPhotoIdx, setAfterPhotoIdx] = useState(0);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getTreeById(treeId);
      setTree(data.tree);
      setVisits(data.visits);
      setEditSpecies(data.tree.species);
      setEditLocation(data.tree.location);
      setEditPlantedOn(data.tree.planted_on);
      setEditStatus(data.tree.status);
      setEditHealthNote('');
      setEditPhotoCaption('');
      if (data.tree.photos.length >= 2) {
        setBeforePhotoIdx(0);
        setAfterPhotoIdx(data.tree.photos.length - 1);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load tree details.'
      );
    } finally {
      setLoading(false);
    }
  }, [treeId]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails, dataVersion]);

  const handleImageFile = (
    e: ChangeEvent<HTMLInputElement>,
    onSuccess: (url: string) => void,
    onError: (msg: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onError('Please upload a JPG, PNG, or WebP photograph.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      onError('Photograph must be smaller than 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSuccess(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveTreeUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (
      permissions.canEditTreeMeta &&
      (!editSpecies.trim() || !editLocation.trim() || !editPlantedOn)
    ) {
      setEditError(
        'Species, campus location, and plantation date are required.'
      );
      return;
    }

    setSavingEdit(true);
    setEditError(null);
    try {
      const payload = permissions.canEditTreeMeta
        ? {
            species: editSpecies.trim(),
            location: editLocation.trim(),
            planted_on: editPlantedOn,
            status: editStatus,
            healthNote: editHealthNote.trim() || undefined,
            photoDataUrl: editPhotoUrl,
            photoCaption: editPhotoCaption.trim() || undefined,
          }
        : {
            status: editStatus,
            healthNote: editHealthNote.trim() || undefined,
            photoDataUrl: editPhotoUrl,
            photoCaption: editPhotoCaption.trim() || undefined,
          };

      await updateTree(treeId, payload);
      setIsEditing(false);
      setEditPhotoUrl(null);
      setEditPhotoCaption('');
      setEditHealthNote('');
      setNotice(
        permissions.canEditTreeMeta
          ? 'Tree record and health condition updated.'
          : 'Tree health status and growth update saved.'
      );
      await loadDetails();
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Failed to update tree record.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteTree = async () => {
    setDeleting(true);
    try {
      await deleteTree(treeId);
      onDeleted();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete tree record.'
      );
      setDeleting(false);
      setConfirmingDelete(false);
    }
  };

  const handleCreateVisit = async (e: FormEvent) => {
    e.preventDefault();
    if (!visitDate) {
      setVisitError('Please select a visit date.');
      return;
    }
    if (!visitVolunteer.trim()) {
      setVisitError('Please enter the volunteer or gardener name.');
      return;
    }
    if (!visitNote.trim()) {
      setVisitError('Please include a brief observation or care note.');
      return;
    }

    setSavingVisit(true);
    setVisitError(null);
    try {
      await createCareVisit({
        tree_id: treeId,
        date: visitDate,
        action: visitAction,
        volunteerName: visitVolunteer.trim(),
        note: visitNote.trim(),
        markCompleted: visitCompleted,
        photoDataUrl: visitPhotoUrl,
      });
      setIsAddingVisit(false);
      setVisitVolunteer(user.name);
      setVisitNote('');
      setVisitPhotoUrl(null);
      setVisitDate(getTodayIso());
      setVisitCompleted(true);
      setNotice('Care visit recorded and added to the growth timeline.');
      await loadDetails();
    } catch (err) {
      setVisitError(
        err instanceof Error ? err.message : 'Unable to save care visit.'
      );
    } finally {
      setSavingVisit(false);
    }
  };

  const handleMarkComplete = async (visitId: number) => {
    setCompletingVisitId(visitId);
    try {
      await markCareVisitCompleted(visitId);
      setNotice('Care visit marked as completed.');
      await loadDetails();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to complete visit.'
      );
    } finally {
      setCompletingVisitId(null);
    }
  };

  // Build unified chronological Tree Growth Timeline (newest first)
  const timelineEntries = useMemo<TimelineEntry[]>(() => {
    if (!tree) return [];
    const items: TimelineEntry[] = [];

    items.push({
      id: `planted-${tree.id}`,
      date: tree.planted_on,
      kind: 'plantation',
      title: 'Sapling Planted & Tagged',
      subtitle: tree.location,
      detail: `Registered as ${tree.tag} (${tree.species}) in the GLA University campus register.`,
    });

    tree.photos.forEach((photo, idx) => {
      items.push({
        id: `photo-${photo.id ?? idx}`,
        date: photo.date,
        kind: 'photo',
        title: photo.caption || 'Field Growth Photograph',
        subtitle: photo.uploaded_by
          ? `Uploaded by ${photo.uploaded_by}`
          : 'Campus Photo Log',
        detail: photo.status_at_date
          ? `Recorded while tree condition was ${photo.status_at_date}.`
          : 'Dated foliage and canopy progression snapshot.',
        status: photo.status_at_date,
        photoPath: photo.path,
      });
    });

    tree.healthHistory.forEach((entry) => {
      items.push({
        id: `health-${entry.id}`,
        date: entry.date,
        kind: 'health',
        title: entry.previous_status
          ? `Health Updated: ${entry.previous_status} → ${entry.new_status}`
          : `Initial Health Logged: ${entry.new_status}`,
        subtitle: `Inspected by ${entry.recorded_by}`,
        detail: entry.note,
        status: entry.new_status,
      });
    });

    visits
      .filter((v) => v.schedule_status === 'Completed')
      .forEach((visit) => {
        items.push({
          id: `visit-${visit.id}`,
          date: visit.date,
          kind: 'visit',
          title: `${visit.action} Completed`,
          subtitle: visit.volunteer_name,
          detail: visit.note,
          photoPath: visit.photo_path || null,
        });
      });

    return items.sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [tree, visits]);

  if (loading) {
    return <PageSkeleton rows={5} />;
  }

  if (error || !tree) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1B4332] hover:underline cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Tree Register
        </button>
        <ErrorStateCard
          title="Tree record unavailable"
          message={error || 'The selected tree could not be loaded.'}
          onRetry={loadDetails}
        />
      </div>
    );
  }

  const orderedPhotos = [...tree.photos].sort((a, b) =>
    a.date > b.date ? 1 : -1
  );
  const safeBeforeIdx = Math.min(beforePhotoIdx, Math.max(0, orderedPhotos.length - 1));
  const safeAfterIdx = Math.min(afterPhotoIdx, Math.max(0, orderedPhotos.length - 1));
  const beforePhoto = orderedPhotos[safeBeforeIdx];
  const afterPhoto = orderedPhotos[safeAfterIdx];

  return (
    <div className="space-y-6">
      {/* Top Return & Role-Aware Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#4C5C53] hover:text-[#133123] transition-colors self-start cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Tree Register</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenAssistantForTree(tree.id)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#1B4332] bg-[#E9F3EC] hover:bg-[#D8EBDD] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Sprout className="h-4 w-4" aria-hidden="true" />
            <span>Care Guidance</span>
          </button>

          {permissions.canUpdateTreeHealth && (
            <button
              type="button"
              onClick={() => {
                setIsEditing((v) => !v);
                setIsAddingVisit(false);
                setConfirmingDelete(false);
                setEditError(null);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#18241E] bg-white hover:bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              <span>
                {isEditing
                  ? 'Close Panel'
                  : permissions.canEditTreeMeta
                    ? 'Edit Tree & Health'
                    : 'Update Health / Photo'}
              </span>
            </button>
          )}

          {permissions.canLogCareVisit && (
            <button
              type="button"
              onClick={() => {
                setIsAddingVisit((v) => !v);
                setIsEditing(false);
                setConfirmingDelete(false);
                setVisitError(null);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>Log Care Visit</span>
            </button>
          )}

          {permissions.canDeleteTree && (
            <button
              type="button"
              onClick={() => {
                setConfirmingDelete((v) => !v);
                setIsEditing(false);
                setIsAddingVisit(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-[#B91C1C] bg-white hover:bg-[#FEF2F2] border border-[#FECACA] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              aria-label="Delete tree record"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Delete Confirmation (Administrator Only) */}
      {confirmingDelete && permissions.canDeleteTree && (
        <div
          role="alertdialog"
          aria-label="Confirm tree deletion"
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden"
        >
          <div className="text-sm text-[#7F1D1D]">
            <p className="font-semibold">
              Permanently remove {tree.tag} ({tree.species})?
            </p>
            <p className="text-xs mt-0.5">
              This will delete the tree record, its care history, and uploaded
              photographs from the campus register.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              className="px-3.5 py-2 text-xs font-medium text-[#4C5C53] bg-white border border-[#DCD6C8] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeleteTree}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg disabled:opacity-60 cursor-pointer"
            >
              {deleting ? 'Removing...' : 'Confirm Delete'}
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="bg-[#E9F3EC] border border-[#B7E4C7] rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#133123] print:hidden"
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

      {/* Active Risk Alerts Banner */}
      {tree.alertLabels.length > 0 && (
        <div
          role="alert"
          className="bg-[#FFF7ED] border border-[#FDBA74] rounded-xl px-4 py-3.5 flex items-start gap-3 text-sm text-[#9A3412]"
        >
          <AlertTriangle
            className="h-5 w-5 text-[#EA580C] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold text-[#7C2D12]">
              Active Health &amp; Care Risk Alerts
            </p>
            <p className="text-xs mt-0.5">
              {tree.alertLabels.join(' · ')}. Tree status is only changed after
              a verified human inspection — missed visits never auto-mark a tree
              Dead.
            </p>
          </div>
        </div>
      )}

      {/* Primary Profile Card + Digital Tree Passport QR Card */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-8 bg-white border border-[#E3DFD3] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-6 relative min-h-[340px] bg-[#E9F3EC]">
            <TreeImage
              src={tree.photo?.path}
              alt={`${tree.species} tagged ${tree.tag} at ${tree.location}`}
              label={`${tree.tag} · ${tree.species}`}
              className="w-full h-full object-cover md:absolute md:inset-0"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#133123]/85 via-[#133123]/30 to-transparent px-4 py-3 text-xs text-white flex items-center justify-between gap-2">
              <span className="truncate">
                {tree.photo?.caption || `${tree.species.split(' (')[0]} Photo`}
              </span>
              {tree.photo?.date && (
                <span className="font-mono tabular-nums shrink-0">
                  {formatDisplayDate(tree.photo.date)}
                </span>
              )}
            </div>
          </div>

          <div className="md:col-span-6 p-6 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-sm font-semibold text-[#2D6A4F] tabular-nums">
                  Tree Tag {tree.tag}
                </span>
                <TreeStatusLabel status={tree.status} />
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#133123] mt-2 leading-tight">
                {tree.species}
              </h1>

              <dl className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 pt-5 border-t border-[#EAE6DC]">
                <div>
                  <dt className="text-xs font-medium text-[#64736A]">
                    Campus Location
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-[#18241E] inline-flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#2D6A4F] shrink-0 mt-0.5" />
                    <span>{tree.location}</span>
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-[#64736A]">
                    Plantation Date &amp; Age
                  </dt>
                  <dd className="mt-1 font-mono text-sm font-medium text-[#18241E] inline-flex items-center gap-1.5 tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-[#2D6A4F] shrink-0" />
                    <span>
                      {formatDisplayDate(tree.planted_on)} ({tree.ageDays}d)
                    </span>
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-[#64736A]">
                    Maintenance Record
                  </dt>
                  <dd className="mt-1 font-mono text-sm font-semibold text-[#18241E] tabular-nums">
                    {visits.length} visits · Last:{' '}
                    {formatDisplayDate(tree.lastVisitDate)}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-[#64736A]">
                    Campus Coordinates
                  </dt>
                  <dd className="mt-1 font-mono text-xs text-[#4C5C53] tabular-nums">
                    {tree.coordinates
                      ? `${tree.coordinates[0].toFixed(5)}° N, ${tree.coordinates[1].toFixed(5)}° E`
                      : 'GLA University, Mathura'}
                  </dd>
                </div>
              </dl>
            </div>

            {!permissions.canUpdateTreeHealth && (
              <p className="mt-5 pt-3 border-t border-[#F2EFE7] text-xs text-[#55635B] flex items-center gap-1.5 print:hidden">
                <ShieldCheck className="h-3.5 w-3.5 text-[#2D6A4F] shrink-0" />
                <span>
                  Signed in as <strong>{user.role}</strong>: you can log care
                  visits and view passports. Health status updates require
                  Campus Gardener or Administrator privileges.
                </span>
              </p>
            )}
          </div>
        </section>

        <div className="xl:col-span-4">
          <TreePassportCard
            tree={tree}
            onOpenPublicPassport={onOpenPublicPassport}
          />
        </div>
      </div>

      {/* Inline Update Tree / Health Inspection Panel */}
      {isEditing && permissions.canUpdateTreeHealth && (
        <section className="bg-white border border-[#2D6A4F]/40 rounded-xl p-6 print:hidden">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#EAE6DC]">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#133123]">
                {permissions.canEditTreeMeta
                  ? 'Update Tree Information & Health Inspection'
                  : 'Record Health Inspection & Growth Photograph'}
              </h2>
              <p className="text-xs text-[#55635B]">
                {permissions.canEditTreeMeta
                  ? 'Modify survival status, inspection notes, tree details, or append a dated growth photograph.'
                  : 'Campus Gardeners can update verified survival health and upload dated growth photographs.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="p-1.5 text-[#55635B] hover:text-[#133123] cursor-pointer"
              aria-label="Close edit form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSaveTreeUpdate} className="mt-5 space-y-5">
            {editError && (
              <p role="alert" className="text-sm text-[#B91C1C] font-medium">
                {editError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {permissions.canEditTreeMeta && (
                <>
                  <div>
                    <label
                      htmlFor="edit-species"
                      className="block text-xs font-semibold text-[#4C5C53]"
                    >
                      Species
                    </label>
                    <input
                      id="edit-species"
                      list="species-suggestions"
                      value={editSpecies}
                      onChange={(e) => setEditSpecies(e.target.value)}
                      className="mt-1.5 w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
                    />
                    <datalist id="species-suggestions">
                      {TREE_SPECIES_LIST.map((sp) => (
                        <option key={sp} value={sp} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-location"
                      className="block text-xs font-semibold text-[#4C5C53]"
                    >
                      Campus Location
                    </label>
                    <input
                      id="edit-location"
                      list="location-suggestions"
                      value={editLocation}
                      onChange={(e) => setEditLocation(e.target.value)}
                      className="mt-1.5 w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
                    />
                    <datalist id="location-suggestions">
                      {places.length > 0
                        ? places.map((place) => (
                            <option key={place.placeId} value={place.name} />
                          ))
                        : CAMPUS_LOCATIONS.map((loc) => (
                            <option key={loc.name} value={loc.name} />
                          ))}
                    </datalist>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-planted-on"
                      className="block text-xs font-semibold text-[#4C5C53]"
                    >
                      Plantation Date
                    </label>
                    <input
                      id="edit-planted-on"
                      type="date"
                      max={getTodayIso()}
                      value={editPlantedOn}
                      onChange={(e) => setEditPlantedOn(e.target.value)}
                      className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F] tabular-nums"
                    />
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="edit-status"
                  className="block text-xs font-semibold text-[#4C5C53]"
                >
                  Verified Health Status
                </label>
                <select
                  id="edit-status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as TreeStatus)}
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
                >
                  {TREE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="edit-health-note"
                  className="block text-xs font-semibold text-[#4C5C53]"
                >
                  Inspection / Status Change Note
                </label>
                <input
                  id="edit-health-note"
                  type="text"
                  value={editHealthNote}
                  onChange={(e) => setEditHealthNote(e.target.value)}
                  placeholder="e.g., New apical shoots observed after mulch replenishment"
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-photo-caption"
                  className="block text-xs font-semibold text-[#4C5C53]"
                >
                  New Growth Photograph Caption (if uploading)
                </label>
                <input
                  id="edit-photo-caption"
                  type="text"
                  value={editPhotoCaption}
                  onChange={(e) => setEditPhotoCaption(e.target.value)}
                  placeholder="e.g., Post-monsoon canopy check — 6 ft height"
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-[#EAE6DC]">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1B4332] hover:underline cursor-pointer">
                <ImagePlus className="h-4 w-4" />
                <span>
                  {editPhotoUrl
                    ? 'New dated photograph attached (will be added to Growth Timeline)'
                    : 'Upload dated growth photograph (JPG, PNG, WebP)'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) =>
                    handleImageFile(
                      e,
                      (url) => {
                        setEditPhotoUrl(url);
                        setEditError(null);
                      },
                      (msg) => setEditError(msg)
                    )
                  }
                  className="sr-only"
                />
              </label>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 text-sm font-medium text-[#4C5C53] bg-[#F6F4EE] hover:bg-[#EAE6DC] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>{savingEdit ? 'Saving...' : 'Save Update'}</span>
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Inline Add Care Visit Panel */}
      {isAddingVisit && permissions.canLogCareVisit && (
        <section className="bg-white border border-[#2D6A4F]/40 rounded-xl p-6 print:hidden">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#EAE6DC]">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#133123]">
                Record Care Visit for {tree.tag}
              </h2>
              <p className="text-xs text-[#55635B]">
                Log watering, fertilizing, pruning, health inspection, or pest
                inspection with an optional field photograph.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsAddingVisit(false)}
              className="p-1.5 text-[#55635B] hover:text-[#133123] cursor-pointer"
              aria-label="Close care visit form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleCreateVisit} className="mt-5 space-y-4">
            {visitError && (
              <p role="alert" className="text-sm text-[#B91C1C] font-medium">
                {visitError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="detail-visit-date"
                  className="block text-xs font-semibold text-[#4C5C53]"
                >
                  Activity Date <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="detail-visit-date"
                  type="date"
                  value={visitDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setVisitDate(nextDate);
                    setVisitCompleted(nextDate <= getTodayIso());
                  }}
                  className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F] tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="detail-visit-action"
                  className="block text-xs font-semibold text-[#4C5C53]"
                >
                  Activity Performed <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="detail-visit-action"
                  value={visitAction}
                  onChange={(e) => setVisitAction(e.target.value as CareAction)}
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
                  htmlFor="detail-visit-volunteer"
                  className="block text-xs font-semibold text-[#4C5C53]"
                >
                  Volunteer / Gardener Name <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="detail-visit-volunteer"
                  type="text"
                  value={visitVolunteer}
                  onChange={(e) => setVisitVolunteer(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="detail-visit-note"
                className="block text-xs font-semibold text-[#4C5C53]"
              >
                Field Notes <span className="text-[#B91C1C]">*</span>
              </label>
              <textarea
                id="detail-visit-note"
                rows={2}
                value={visitNote}
                onChange={(e) => setVisitNote(e.target.value)}
                placeholder="Describe watering volume, pest signs, pruning work, or soil moisture..."
                className="mt-1.5 w-full px-3 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] focus:outline-none focus:border-[#2D6A4F]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#EAE6DC]">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-sm text-[#4C5C53] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visitCompleted}
                    onChange={(e) => setVisitCompleted(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#1B4332]"
                  />
                  <span>Completed</span>
                </label>

                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B4332] hover:underline cursor-pointer">
                  <ImagePlus className="h-4 w-4" />
                  <span>
                    {visitPhotoUrl
                      ? 'Visit photo attached'
                      : 'Attach optional photo'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                      handleImageFile(
                        e,
                        (url) => {
                          setVisitPhotoUrl(url);
                          setVisitError(null);
                        },
                        (msg) => setVisitError(msg)
                      )
                    }
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAddingVisit(false)}
                  className="px-4 py-2 text-sm font-medium text-[#4C5C53] bg-[#F6F4EE] hover:bg-[#EAE6DC] rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingVisit}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {savingVisit ? 'Recording...' : 'Save Care Visit'}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Before / After Photo Comparison (when 2+ dated photos exist) */}
      {orderedPhotos.length >= 2 && beforePhoto && afterPhoto && (
        <section className="bg-white border border-[#E3DFD3] rounded-2xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EAE6DC]">
            <div className="flex items-center gap-2">
              <Columns2 className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-semibold text-[#133123]">
                  Before &amp; After Growth Comparison
                </h2>
                <p className="text-xs text-[#55635B]">
                  Compare earlier and recent field photographs to evaluate canopy
                  and vigor changes over time.
                </p>
              </div>
            </div>
            <span className="font-mono text-xs font-semibold text-[#1B4332] bg-[#E9F3EC] px-2.5 py-1 rounded-md tabular-nums self-start sm:self-auto">
              {diffDaysBetween(beforePhoto.date, afterPhoto.date)} days between
              photos
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Earlier Photo */}
            <div className="border border-[#EAE6DC] rounded-xl overflow-hidden bg-[#FAF8F4]">
              <div className="px-4 py-2.5 bg-white border-b border-[#EAE6DC] flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#4C5C53]">
                  Earlier Snapshot (Before)
                </span>
                <select
                  aria-label="Select earlier photograph"
                  value={safeBeforeIdx}
                  onChange={(e) => setBeforePhotoIdx(Number(e.target.value))}
                  className="text-xs font-mono bg-[#FAF8F4] border border-[#DCD6C8] rounded-md px-2 py-1 text-[#133123]"
                >
                  {orderedPhotos.map((p, idx) => (
                    <option key={p.id ?? idx} value={idx}>
                      {formatDisplayDate(p.date)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="h-72 bg-[#E9F3EC]">
                <TreeImage
                  src={beforePhoto.path}
                  alt={beforePhoto.caption || 'Earlier tree photo'}
                  label={beforePhoto.date}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3.5 flex items-center justify-between gap-2">
                <p className="text-xs text-[#4C5C53] truncate">
                  {beforePhoto.caption || 'Baseline plantation photograph'}
                </p>
                {beforePhoto.status_at_date && (
                  <TreeStatusLabel status={beforePhoto.status_at_date} />
                )}
              </div>
            </div>

            {/* Later Photo */}
            <div className="border border-[#EAE6DC] rounded-xl overflow-hidden bg-[#FAF8F4]">
              <div className="px-4 py-2.5 bg-white border-b border-[#EAE6DC] flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#1B4332]">
                  Latest Snapshot (After)
                </span>
                <select
                  aria-label="Select later photograph"
                  value={safeAfterIdx}
                  onChange={(e) => setAfterPhotoIdx(Number(e.target.value))}
                  className="text-xs font-mono bg-[#FAF8F4] border border-[#DCD6C8] rounded-md px-2 py-1 text-[#133123]"
                >
                  {orderedPhotos.map((p, idx) => (
                    <option key={p.id ?? idx} value={idx}>
                      {formatDisplayDate(p.date)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="h-72 bg-[#E9F3EC]">
                <TreeImage
                  src={afterPhoto.path}
                  alt={afterPhoto.caption || 'Recent tree photo'}
                  label={afterPhoto.date}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3.5 flex items-center justify-between gap-2">
                <p className="text-xs text-[#4C5C53] truncate">
                  {afterPhoto.caption || 'Latest inspection photograph'}
                </p>
                {afterPhoto.status_at_date && (
                  <TreeStatusLabel status={afterPhoto.status_at_date} />
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Visual Tree Growth Timeline */}
      <section className="bg-white border border-[#E3DFD3] rounded-2xl p-6">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#EAE6DC]">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#133123]">
              Tree Growth &amp; Health Timeline
            </h2>
            <p className="text-xs text-[#55635B] mt-0.5">
              Chronological progression from plantation through dated
              photographs, health assessments, and completed care activities.
            </p>
          </div>
          <span className="font-mono text-xs text-[#55635B] tabular-nums">
            {timelineEntries.length} milestones
          </span>
        </div>

        <ol className="mt-5 relative border-l-2 border-[#E3DFD3] ml-3 space-y-5">
          {timelineEntries.map((entry) => {
            const dotClass =
              entry.kind === 'health'
                ? 'bg-[#D97706]'
                : entry.kind === 'photo'
                  ? 'bg-[#1B4332]'
                  : entry.kind === 'plantation'
                    ? 'bg-[#2D6A4F]'
                    : 'bg-[#52B788]';

            return (
              <li key={entry.id} className="pl-6 relative">
                <span
                  aria-hidden="true"
                  className={`absolute -left-[9px] top-1.5 h-4 w-4 rounded-full border-2 border-white ${dotClass}`}
                />
                <div className="p-4 rounded-xl bg-[#FAF8F4] border border-[#EAE6DC] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#133123] tabular-nums">
                        {formatDisplayDate(entry.date)}
                      </span>
                      <span className="text-[#A8B3AC]" aria-hidden="true">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#55635B]">
                        {entry.kind === 'photo' && (
                          <Camera className="h-3 w-3 text-[#1B4332]" />
                        )}
                        {entry.kind === 'health' && (
                          <HeartPulse className="h-3 w-3 text-[#D97706]" />
                        )}
                        {entry.kind === 'visit' && (
                          <ClipboardCheck className="h-3 w-3 text-[#2D6A4F]" />
                        )}
                        <span>{entry.subtitle}</span>
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#133123] mt-1">
                      {entry.title}
                    </p>
                    <p className="text-xs text-[#4C5C53] mt-1 leading-relaxed">
                      {entry.detail}
                    </p>
                    {entry.status && (
                      <div className="mt-2">
                        <TreeStatusLabel status={entry.status} />
                      </div>
                    )}
                  </div>

                  {entry.photoPath && (
                    <div className="h-24 w-36 rounded-lg overflow-hidden border border-[#DCD6C8] shrink-0 bg-[#E9F3EC]">
                      <TreeImage
                        src={entry.photoPath}
                        alt={entry.title}
                        label={entry.date}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Complete Care Visit History Table */}
      <section className="bg-white border border-[#E3DFD3] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EAE6DC] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#133123]">
              Complete Care Visit History
            </h2>
            <p className="text-xs text-[#55635B] mt-0.5">
              All completed maintenance visits, upcoming tasks, and overdue
              follow-ups for {tree.tag}.
            </p>
          </div>
          <span className="font-mono text-xs text-[#55635B] tabular-nums">
            {visits.length} {visits.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        {visits.length === 0 ? (
          <div className="p-6">
            <EmptyStateCard
              title="No care visits recorded yet"
              description="Log the first watering, fertilizing, pruning, health inspection, or pest inspection visit for this tree."
              actionLabel={
                permissions.canLogCareVisit ? 'Log Care Visit' : undefined
              }
              onAction={
                permissions.canLogCareVisit
                  ? () => setIsAddingVisit(true)
                  : undefined
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAE6DC] bg-[#FAF8F4] text-xs font-semibold text-[#55635B]">
                  <th className="py-3 px-6">Date</th>
                  <th className="py-3 px-4">Activity</th>
                  <th className="py-3 px-4">Volunteer / Gardener</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Notes &amp; Photo</th>
                  <th className="py-3 px-6 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE6DC] text-sm">
                {visits.map((visit) => (
                  <tr
                    key={visit.id}
                    className="hover:bg-[#FAF8F4] transition-colors"
                  >
                    <td className="py-3.5 px-6 font-mono text-xs text-[#4C5C53] whitespace-nowrap tabular-nums">
                      {formatDisplayDate(visit.date)}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#133123] whitespace-nowrap">
                      {visit.action}
                    </td>
                    <td className="py-3.5 px-4 text-[#4C5C53] whitespace-nowrap">
                      {visit.volunteer_name}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <VisitStatusLabel status={visit.schedule_status} />
                    </td>
                    <td className="py-3.5 px-4 text-[#55635B] min-w-[240px]">
                      <div className="flex items-center gap-3">
                        {visit.photo_path && (
                          <div className="h-10 w-12 rounded-md overflow-hidden border border-[#DCD6C8] shrink-0">
                            <TreeImage
                              src={visit.photo_path}
                              alt={`${visit.action} visit photo`}
                              label={visit.date}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                        <span>{visit.note}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap print:hidden">
                      {visit.schedule_status !== 'Completed' ? (
                        permissions.canCompleteCareVisit ? (
                          <button
                            type="button"
                            disabled={completingVisitId === visit.id}
                            onClick={() => handleMarkComplete(visit.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1B4332] bg-[#E9F3EC] hover:bg-[#D8EBDD] rounded-md transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>
                              {completingVisitId === visit.id
                                ? 'Saving...'
                                : 'Mark Done'}
                            </span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#78877E]">
                            Pending review
                          </span>
                        )
                      ) : (
                        <span className="text-xs text-[#78877E]">Logged</span>
                      )}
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
