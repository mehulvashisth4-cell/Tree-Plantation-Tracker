import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Camera,
  ClipboardCheck,
  HeartPulse,
  MapPin,
  Printer,
  Trees,
} from 'lucide-react';
import { getPublicTreePassport } from '../services/api.js';
import type { EnrichedCareVisit, TreeWithDetails } from '../types/models';
import { ErrorStateCard, PageSkeleton } from '../components/StateFeedback';
import {
  TreeStatusLabel,
  VisitStatusLabel,
  formatDisplayDate,
} from '../components/StatusIndicator';
import { TreeImage } from '../components/TreeImage';
import { TreePassportCard } from '../components/TreePassportCard';

interface PublicPassportPageProps {
  tag: string;
  isSignedIn: boolean;
  onExitPassport: () => void;
}

export function PublicPassportPage({
  tag,
  isSignedIn,
  onExitPassport,
}: PublicPassportPageProps) {
  const [tree, setTree] = useState<TreeWithDetails | null>(null);
  const [visits, setVisits] = useState<EnrichedCareVisit[]>([]);
  const [reportingDate, setReportingDate] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPassport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getPublicTreePassport(tag);
      setTree(data.tree);
      setVisits(data.visits);
      setReportingDate(data.reportingDate);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Could not locate a Digital Tree Passport for tag ${tag}.`
      );
    } finally {
      setLoading(false);
    }
  }, [tag]);

  useEffect(() => {
    loadPassport();
  }, [loadPassport]);

  return (
    <div className="min-h-screen bg-[#F6F4EE] text-[#18241E]">
      {/* Top Passport Bar */}
      <header className="bg-[#1B4332] text-white print:bg-white print:text-[#133123] print:border-b print:border-[#DCD6C8]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-[#2D6A4F] border border-white/15 flex items-center justify-center shrink-0">
              <Trees className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-semibold text-base leading-tight truncate">
                Digital Tree Passport
              </p>
              <p className="text-[11px] text-[#B7E4C7] print:text-[#55635B] truncate">
                GLA University, Mathura · Campus Survival &amp; Accountability Register
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#133123] bg-white hover:bg-[#FAF8F4] rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print Passport</span>
            </button>
            <button
              type="button"
              onClick={onExitPassport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#23553E] rounded-lg transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSignedIn ? 'Return to Portal' : 'Sign In to Portal'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {loading ? (
          <PageSkeleton rows={5} />
        ) : error || !tree ? (
          <ErrorStateCard
            title={`Passport not found for "${tag}"`}
            message={
              error ||
              'Verify the Tree Tag ID on the physical campus plaque and try again.'
            }
            onRetry={loadPassport}
          />
        ) : (
          <>
            {/* Active Risk Warning Banner */}
            {tree.alertLabels.length > 0 && (
              <div
                role="alert"
                className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3.5 flex items-start gap-3 text-sm text-[#991B1B]"
              >
                <AlertTriangle className="h-5 w-5 text-[#B91C1C] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#7F1D1D]">
                    Tree Health &amp; Care Advisory
                  </p>
                  <p className="text-xs mt-0.5">
                    {tree.alertLabels.join(' · ')}. Campus gardeners and eco-club
                    volunteers can sign in to log a care visit or health
                    inspection.
                  </p>
                </div>
              </div>
            )}

            {/* Main Profile + QR Code */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <section className="lg:col-span-8 bg-white border border-[#E3DFD3] rounded-2xl overflow-hidden flex flex-col">
                <div className="relative h-72 sm:h-96 bg-[#E9F3EC]">
                  <TreeImage
                    src={tree.photo?.path}
                    alt={`${tree.species} (${tree.tag}) at ${tree.location}`}
                    label={`${tree.tag} · ${tree.species}`}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#133123]/85 via-[#133123]/30 to-transparent px-5 py-4 flex items-end justify-between gap-3 text-white">
                    <div>
                      <span className="font-mono text-xs font-semibold text-[#B7E4C7] tabular-nums">
                        UNIQUE TREE ID · {tree.tag}
                      </span>
                      <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight mt-0.5">
                        {tree.species}
                      </h1>
                    </div>
                  </div>
                </div>

                <div className="p-6 flex-1 flex flex-col justify-between">
                  <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-4">
                    <div>
                      <dt className="text-xs font-medium text-[#64736A]">
                        Current Health Status
                      </dt>
                      <dd className="mt-1.5">
                        <TreeStatusLabel status={tree.status} />
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs font-medium text-[#64736A]">
                        Campus Location
                      </dt>
                      <dd className="mt-1.5 text-sm font-medium text-[#18241E] inline-flex items-start gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#2D6A4F] shrink-0 mt-0.5" />
                        <span>{tree.location}</span>
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs font-medium text-[#64736A]">
                        Plantation Date
                      </dt>
                      <dd className="mt-1.5 font-mono text-sm font-medium text-[#18241E] inline-flex items-center gap-1.5 tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-[#2D6A4F] shrink-0" />
                        <span>{formatDisplayDate(tree.planted_on)}</span>
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs font-medium text-[#64736A]">
                        Time Since Planting
                      </dt>
                      <dd className="mt-1 font-mono text-sm font-semibold text-[#133123] tabular-nums">
                        {tree.ageDays} days
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs font-medium text-[#64736A]">
                        Total Care Visits
                      </dt>
                      <dd className="mt-1 font-mono text-sm font-semibold text-[#133123] tabular-nums">
                        {visits.length} recorded
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs font-medium text-[#64736A]">
                        Passport Verified On
                      </dt>
                      <dd className="mt-1 font-mono text-xs text-[#4C5C53] tabular-nums">
                        {formatDisplayDate(reportingDate)}
                      </dd>
                    </div>
                  </dl>
                </div>
              </section>

              <div className="lg:col-span-4">
                <TreePassportCard tree={tree} compact />
              </div>
            </div>

            {/* Previous Photographs Archive */}
            <section className="bg-white border border-[#E3DFD3] rounded-2xl p-6">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#EAE6DC]">
                <div className="flex items-center gap-2">
                  <Camera className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
                  <h2 className="font-display text-lg font-semibold text-[#133123]">
                    Dated Photograph Archive
                  </h2>
                </div>
                <span className="font-mono text-xs text-[#55635B] tabular-nums">
                  {tree.photos.length}{' '}
                  {tree.photos.length === 1 ? 'photo' : 'photos'}
                </span>
              </div>

              {tree.photos.length === 0 ? (
                <p className="mt-4 text-sm text-[#55635B]">
                  No field photographs have been archived yet.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {tree.photos.map((photo, idx) => (
                    <figure
                      key={photo.id ?? `${photo.date}-${idx}`}
                      className="rounded-xl overflow-hidden border border-[#EAE6DC] bg-[#FAF8F4]"
                    >
                      <div className="h-52 bg-[#E9F3EC]">
                        <TreeImage
                          src={photo.path}
                          alt={photo.caption || `${tree.species} on ${photo.date}`}
                          label={photo.date}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <figcaption className="p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-[#133123] tabular-nums">
                            {formatDisplayDate(photo.date)}
                          </span>
                          {photo.status_at_date && (
                            <TreeStatusLabel status={photo.status_at_date} />
                          )}
                        </div>
                        {photo.caption && (
                          <p className="text-xs text-[#4C5C53] mt-1.5 leading-relaxed">
                            {photo.caption}
                          </p>
                        )}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </section>

            {/* Health Inspection History */}
            {tree.healthHistory.length > 0 && (
              <section className="bg-white border border-[#E3DFD3] rounded-2xl p-6">
                <div className="flex items-center gap-2 pb-4 border-b border-[#EAE6DC]">
                  <HeartPulse
                    className="h-4 w-4 text-[#2D6A4F]"
                    aria-hidden="true"
                  />
                  <h2 className="font-display text-lg font-semibold text-[#133123]">
                    Health Status Assessment Log
                  </h2>
                </div>
                <ol className="mt-4 space-y-3">
                  {tree.healthHistory.map((item) => (
                    <li
                      key={item.id}
                      className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#EAE6DC] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[#4C5C53] tabular-nums">
                            {formatDisplayDate(item.date)}
                          </span>
                          <span className="text-[#A8B3AC]">·</span>
                          {item.previous_status ? (
                            <span className="text-xs font-medium text-[#18241E]">
                              {item.previous_status} →{' '}
                              <strong>{item.new_status}</strong>
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-[#18241E]">
                              Initial condition:{' '}
                              <strong>{item.new_status}</strong>
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#55635B] mt-1">
                          {item.note}
                        </p>
                      </div>
                      <span className="text-xs text-[#64736A] whitespace-nowrap">
                        Inspector: {item.recorded_by}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {/* Complete Care History */}
            <section className="bg-white border border-[#E3DFD3] rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#EAE6DC] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ClipboardCheck
                    className="h-4 w-4 text-[#2D6A4F]"
                    aria-hidden="true"
                  />
                  <h2 className="font-display text-lg font-semibold text-[#133123]">
                    Complete Care History
                  </h2>
                </div>
                <span className="font-mono text-xs text-[#55635B] tabular-nums">
                  {visits.length} {visits.length === 1 ? 'visit' : 'visits'}
                </span>
              </div>

              {visits.length === 0 ? (
                <p className="p-6 text-sm text-[#55635B]">
                  No maintenance visits have been recorded for this tree yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EAE6DC] bg-[#FAF8F4] text-xs font-semibold text-[#55635B]">
                        <th className="py-3 px-6">Date</th>
                        <th className="py-3 px-4">Activity</th>
                        <th className="py-3 px-4">Volunteer / Gardener</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-6">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAE6DC] text-sm">
                      {visits.map((visit) => (
                        <tr key={visit.id}>
                          <td className="py-3 px-6 font-mono text-xs text-[#4C5C53] whitespace-nowrap tabular-nums">
                            {formatDisplayDate(visit.date)}
                          </td>
                          <td className="py-3 px-4 font-medium text-[#133123] whitespace-nowrap">
                            {visit.action}
                          </td>
                          <td className="py-3 px-4 text-[#4C5C53] whitespace-nowrap">
                            {visit.volunteer_name}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <VisitStatusLabel status={visit.schedule_status} />
                          </td>
                          <td className="py-3 px-6 text-[#55635B] min-w-[220px]">
                            {visit.note}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
