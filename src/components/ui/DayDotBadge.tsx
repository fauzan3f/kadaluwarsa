import type { ExpirationStatus } from '@/lib/api/types';
import { statusLabel } from '@/lib/format';

export function DayDotBadge({
  status,
  compact = false,
}: {
  status: ExpirationStatus | string;
  compact?: boolean;
}) {
  const modifier =
    status === 'KEDALUWARSA'
      ? 'expired'
      : status === 'MENDEKATI_KEDALUWARSA'
        ? 'warning'
        : 'safe';

  return (
    <span className={`daydot daydot--${modifier}`}>
      <span className="daydot__pip" aria-hidden="true" />
      <span>{compact ? (modifier === 'warning' ? 'Perhatian' : statusLabel(status)) : statusLabel(status)}</span>
    </span>
  );
}
