import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { availabilityApi, parkingSpacesApi } from '../api/parkingSpaces'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Alert, EmptyState, ErrorState, LoadingState } from '../components/feedback'
import { PeriodForm } from '../components/PeriodForm'
import { useApiData } from '../hooks/useApiData'
import type { AvailabilityPeriod, DayName } from '../types/api'
import { SOFIA_TZ } from '../utils/dateTime'
import { isNotFound, translateError } from '../utils/errors'
import { WEEK_DAYS } from '../utils/format'

export function SpaceAvailabilityPage() {
  const { id } = useParams()
  return <Availability key={id} spaceId={Number(id)} />
}

function periodText(p: AvailabilityPeriod): string {
  return p.startTime === '00:00' && p.endTime === '24:00' ? 'Цял ден (00:00 - 24:00)' : `${p.startTime} - ${p.endTime}`
}

function Availability({ spaceId }: { spaceId: number }) {
  const [params] = useSearchParams()
  const { data, error, loading, reload } = useApiData(async () => {
    const [space, availability] = await Promise.all([parkingSpacesApi.get(spaceId), availabilityApi.get(spaceId)])
    return { space, availability }
  })
  const [adding, setAdding] = useState<DayName | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const [toDelete, setToDelete] = useState<AvailabilityPeriod | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string>()
  const [notice, setNotice] = useState<string>()

  if (loading && !data) return <LoadingState label="Зареждане на наличността..." />
  if (isNotFound(error)) {
    return (
      <EmptyState title="Паркомястото не е намерено">
        <Link to="/owner">Назад към таблото</Link>
      </EmptyState>
    )
  }
  if (error != null && !data) return <ErrorState message={translateError(error)} onRetry={reload} />

  const { space, availability } = data!
  const periods = availability.periods

  // Runs an API call, shows its result and refreshes the schedule.
  const run = async (action: () => Promise<unknown>, success: string): Promise<boolean> => {
    setActionError(undefined)
    setNotice(undefined)
    try {
      await action()
      setNotice(success)
      reload()
      return true
    } catch (err) {
      setActionError(translateError(err)) // overlap, invalid time, or ExistingReservations
      return false
    }
  }

  const addPeriod = async (day: DayName, start: string, end: string) => {
    if (await run(() => availabilityApi.create(spaceId, { dayOfWeek: day, startTime: start, endTime: end }), 'Периодът е добавен.')) {
      setAdding(null)
    }
  }

  const updatePeriod = async (period: AvailabilityPeriod, start: string, end: string) => {
    if (await run(() => availabilityApi.update(spaceId, period.id, { dayOfWeek: period.dayOfWeek, startTime: start, endTime: end }), 'Периодът е обновен.')) {
      setEditing(null)
    }
  }

  const deletePeriod = async () => {
    if (!toDelete || busy) return
    setBusy(true)
    await run(() => availabilityApi.remove(spaceId, toDelete.id), 'Периодът е изтрит.')
    setBusy(false)
    setToDelete(null)
  }

  // Presets only fill days that have no periods yet, so they can never overlap existing ones.
  const applyPreset = async (days: DayName[], start: string, end: string, label: string) => {
    const empty = days.filter((d) => !periods.some((p) => p.dayOfWeek === d))
    if (empty.length === 0) {
      setNotice('Всички тези дни вече имат зададено време.')
      return
    }
    setActionError(undefined)
    setBusy(true)
    try {
      for (const day of empty) await availabilityApi.create(spaceId, { dayOfWeek: day, startTime: start, endTime: end })
      setNotice(`${label}: добавени са ${empty.length} дни.`)
    } catch (err) {
      setActionError(translateError(err))
    } finally {
      setBusy(false)
      reload()
    }
  }

  const weekdays: DayName[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']

  return (
    <>
      <Link to="/owner" className="btn btn-ghost btn-sm" style={{ marginBottom: 12 }}>
        <ArrowLeft size={16} aria-hidden="true" /> Назад към таблото
      </Link>

      {params.get('new') === '1' && (
        <Alert kind="success">
          <strong>Паркомястото е създадено!</strong> Сега задайте кога може да се резервира. Докато няма зададена
          наличност, шофьорите не могат да го резервират.
        </Alert>
      )}

      <div className="card" style={{ maxWidth: 860 }}>
        <h2 style={{ marginBottom: 4 }}>Наличност: {space.title}</h2>
        <p className="muted">
          Задайте в кои дни и часове паркомястото е свободно всяка седмица. Времената са по българско време ({SOFIA_TZ}).
          Можете да добавите няколко периода в един ден.
        </p>

        {periods.length === 0 && (
          <Alert kind="warning">Паркомястото още няма наличност и не може да бъде резервирано.</Alert>
        )}
        {notice && <Alert kind="success" onClose={() => setNotice(undefined)}>{notice}</Alert>}
        {actionError && <Alert kind="error" onClose={() => setActionError(undefined)}>{actionError}</Alert>}

        <div className="btn-row" style={{ marginBottom: 18 }}>
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => applyPreset(WEEK_DAYS.map((d) => d.value), '00:00', '24:00', 'Всеки ден, цял ден')}>
            Бързо: всеки ден, цял ден
          </button>
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => applyPreset(weekdays, '08:00', '18:00', 'Работни дни 08:00 - 18:00')}>
            Бързо: работни дни 08:00 - 18:00
          </button>
        </div>

        <div>
          {WEEK_DAYS.map((day) => {
            const dayPeriods = periods
              .filter((p) => p.dayOfWeek === day.value)
              .sort((a, b) => a.startTime.localeCompare(b.startTime))
            return (
              <div className="avail-day" key={day.value}>
                <strong style={{ color: 'var(--navy)' }}>{day.label}</strong>
                <div>
                  {dayPeriods.length === 0 && adding !== day.value && <span className="muted">Не се отдава</span>}
                  {dayPeriods.map((p) =>
                    editing === p.id ? (
                      <PeriodForm
                        key={p.id}
                        idPrefix={`edit-${p.id}`}
                        initialStart={p.startTime}
                        initialEnd={p.endTime}
                        submitLabel="Запази"
                        onSubmit={(s, e) => updatePeriod(p, s, e)}
                        onCancel={() => setEditing(null)}
                      />
                    ) : (
                      <div className="period" key={p.id}>
                        <span className="period-time">{periodText(p)}</span>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setEditing(p.id); setAdding(null) }} aria-label={`Редактирай периода ${periodText(p)} в ${day.label}`}>
                          <Pencil size={15} aria-hidden="true" /> Редактирай
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setToDelete(p)} aria-label={`Изтрий периода ${periodText(p)} в ${day.label}`}>
                          <Trash2 size={15} aria-hidden="true" /> Изтрий
                        </button>
                      </div>
                    ),
                  )}
                  {adding === day.value ? (
                    <PeriodForm
                      idPrefix={`add-${day.value}`}
                      submitLabel="Добави"
                      onSubmit={(s, e) => addPeriod(day.value, s, e)}
                      onCancel={() => setAdding(null)}
                    />
                  ) : (
                    <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 4 }} onClick={() => { setAdding(day.value); setEditing(null) }} aria-label={`Добави период в ${day.label}`}>
                      <Plus size={15} aria-hidden="true" /> Добави период
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {toDelete && (
        <ConfirmDialog
          title="Изтриване на период"
          confirmLabel="Да, изтрий"
          danger
          busy={busy}
          onConfirm={deletePeriod}
          onCancel={() => setToDelete(null)}
        >
          Да изтрия ли периода <strong>{periodText(toDelete)}</strong>? Ако има предстоящи резервации в него, изтриването ще бъде отказано.
        </ConfirmDialog>
      )}
    </>
  )
}
