import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import type { TreeStatus, VisitScheduleStatus } from '../types/models';

/**
 * Semantic 4-tier tree survival status rendered as crisp icon + text
 * (Healthy, Needs Attention, Critical, Dead — never conveyed by color alone).
 */
export function TreeStatusLabel({ status }: { status: TreeStatus }) {
  if (status === 'Healthy') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E6B43] whitespace-nowrap">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Healthy</span>
      </span>
    );
  }
  if (status === 'Needs Attention') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#B45309] whitespace-nowrap">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Needs Attention</span>
      </span>
    );
  }
  if (status === 'Critical') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#C2410C] whitespace-nowrap">
        <AlertOctagon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Critical</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#991B1B] whitespace-nowrap">
      <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Dead</span>
    </span>
  );
}

/**
 * Semantic care-visit schedule status (Completed, Pending, Overdue).
 */
export function VisitStatusLabel({ status }: { status: VisitScheduleStatus }) {
  if (status === 'Completed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E6B43] whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Completed</span>
      </span>
    );
  }
  if (status === 'Overdue') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Overdue</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309] whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Pending</span>
    </span>
  );
}

export function formatDisplayDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
