import { CalendarX, Clock, Hash, MapPin, UserRound } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { reservationsApi } from '../api/reservations'
import { useApiData } from '../hooks/useApiData'
import type { Reservation } from '../types/api'
import { formatDuration, formatSofiaDate, formatSofiaDateTime } from '../utils/dateTime'
import { translateError } from '../utils/errors'
import { formatPrice } from '../utils/format'
import { canCancel, groupOf, isInProgress, statusLabel } from '../utils/reservationView'
import type { ReservationGroup } from '../utils/reservationView'
import { ConfirmDialog } from './ConfirmDialog'
import { Alert, EmptyState, ErrorState, LoadingState } from './feedback'

type Mode = 'driver' | 'owner'

interface ReservationListProps {
  mode: Mode
  loader: () => Promise<Reservation[]>
  emptyAction?: ReactNode
}

const TABS: { value: ReservationGroup; label: string }[] = [
  { value: 'upcoming', label: 'Предстоящи' },
  { value: 'past', label: 'Минали' },
  { value: 'cancelled', label: 'Отказани' },
]

function StatusBadge({ reservation }: { reservation: Reservation }) {
  const group = groupOf(reservation)
  if (group === 'cancelled') return <span className="badge badge-red">Отказана</span>
  if (group === 'past') return <span className="badge">Минала</span>
  if (isInProgress(reservation)) return <span className="badge badge-blue">В момента</span>
  return <span className="badge badge-green">{statusLabel(reservation.status)}</span>
}

/** Shared by "My reservations" (driver) and "Received reservations" (owner). */
export function ReservationList({ mode, loader, emptyAction }: ReservationListProps) {
  const { data, error, loading, reload } = useApiData(loader)
  const [tab, setTab] = useState<ReservationGroup>('upcoming')
  const [toCancel, setToCancel] = useState<Reservation | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string>()
  const [notice, setNotice] = useState<string>()

  if (loading && !data) return <LoadingState label="Зареждане на резервациите..." />
  if (error != null && !data) return <ErrorState message={translateError(error)} onRetry={reload} />

  const all = data ?? []
  const groups: Record<ReservationGroup, Reservation[]> = { upcoming: [], past: [], cancelled: [] }
  for (const r of all) groups[groupOf(r)].push(r)
  // Upcoming: soonest first. Past and cancelled: most recent first.
  groups.upcoming.sort((a, b) => a.startTime.localeCompare(b.startTime))
  groups.past.sort((a, b) => b.startTime.localeCompare(a.startTime))
  groups.cancelled.sort((a, b) => b.startTime.localeCompare(a.startTime))
  const visible = groups[tab]

  const doCancel = async () => {
    if (!toCancel || cancelling) return
    setCancelling(true)
    try {
      await reservationsApi.cancel(toCancel.id)
      setNotice('Резервацията е отказана.')
      setCancelError(undefined)
      setToCancel(null)
      reload() // refresh the list from the server
    } catch (err) {
      setCancelError(translateError(err))
      setToCancel(null)
      reload() // the reservation may have changed meanwhile
    } finally {
      setCancelling(false)
    }
  }

  return (
    <>
      {notice && <Alert kind="success" onClose={() => setNotice(undefined)}>{notice}</Alert>}
      {cancelError && <Alert kind="error" onClose={() => setCancelError(undefined)}>{cancelError}</Alert>}

      <div className="tabs" role="group" aria-label="Филтър по състояние">
        {TABS.map((t) => (
          <button key={t.value} type="button" className="tab" aria-pressed={tab === t.value} onClick={() => setTab(t.value)}>
            {t.label} ({groups[t.value].length})
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={<CalendarX size={40} aria-hidden="true" />} title={emptyTitle(mode, tab)} action={tab === 'upcoming' ? emptyAction : undefined}>
          {all.length === 0 && mode === 'owner'
            ? 'Когато шофьор резервира ваше паркомясто, резервацията ще се покаже тук.'
            : undefined}
        </EmptyState>
      ) : (
        <div className="stack">
          {visible.map((r) => (
            <article className="card card-tight res-card" key={r.id}>
              <div>
                <h3>
                  <Link to={`/parking/${r.parkingSpaceId}`}>{r.parkingSpaceTitle}</Link>
                </h3>
                <div className="res-meta">
                  <span>
                    <MapPin size={15} aria-hidden="true" /> {r.parkingSpaceAddress}
                  </span>
                  <span>
                    <Clock size={15} aria-hidden="true" />
                    {formatSofiaDateTime(r.startTime)} - {formatSofiaDateTime(r.endTime)} (
                    {formatDuration(Math.round((new Date(r.endTime).getTime() - new Date(r.startTime).getTime()) / 60000))})
                  </span>
                  {mode === 'owner' && (
                    <span>
                      <UserRound size={15} aria-hidden="true" /> Шофьор: {r.driverName}
                    </span>
                  )}
                  <span>
                    <Hash size={15} aria-hidden="true" /> № {r.id} · направена на {formatSofiaDate(r.createdAt)}
                  </span>
                </div>
              </div>
              <div className="res-side">
                <StatusBadge reservation={r} />
                <div className="price">{formatPrice(r.totalPrice)}</div>
                {canCancel(r) && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setToCancel(r)}>
                    Откажи резервацията
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {toCancel && (
        <ConfirmDialog
          title="Отказване на резервация"
          confirmLabel="Да, откажи"
          cancelLabel="Не, запази"
          danger
          busy={cancelling}
          onConfirm={doCancel}
          onCancel={() => setToCancel(null)}
        >
          <p style={{ marginBottom: 8 }}>
            Сигурни ли сте, че искате да откажете резервацията за <strong>{toCancel.parkingSpaceTitle}</strong>?
          </p>
          <p className="muted small" style={{ marginBottom: 0 }}>
            {formatSofiaDateTime(toCancel.startTime)} - {formatSofiaDateTime(toCancel.endTime)}.{' '}
            {mode === 'owner' ? 'Шофьорът ще загуби резервацията си.' : 'След отказа периодът отново ще е свободен за други.'}
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

function emptyTitle(mode: Mode, tab: ReservationGroup): string {
  if (tab === 'upcoming') return mode === 'owner' ? 'Няма предстоящи резервации' : 'Нямате предстоящи резервации'
  if (tab === 'past') return 'Няма минали резервации'
  return 'Няма отказани резервации'
}
