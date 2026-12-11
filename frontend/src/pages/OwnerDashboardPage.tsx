import { Eye, MapPin, Pencil, Plus, Power, ParkingSquare, Clock } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { availabilityApi, parkingSpacesApi } from '../api/parkingSpaces'
import { reservationsApi } from '../api/reservations'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Alert, EmptyState, ErrorState, LoadingState } from '../components/feedback'
import { useApiData } from '../hooks/useApiData'
import type { ParkingSpace } from '../types/api'
import { translateError } from '../utils/errors'
import { formatPrice } from '../utils/format'
import { groupOf } from '../utils/reservationView'

async function loadDashboard() {
  const [spaces, received] = await Promise.all([parkingSpacesApi.listMine(), reservationsApi.listForOwner()])
  // How many availability periods each space has (a space without any cannot be booked).
  const periodCounts = new Map<number, number>()
  await Promise.all(
    spaces.map(async (s) => {
      try {
        periodCounts.set(s.id, (await availabilityApi.get(s.id)).periods.length)
      } catch {
        periodCounts.set(s.id, -1) // unknown: do not claim anything about it
      }
    }),
  )
  return { spaces, received, periodCounts }
}

export function OwnerDashboardPage() {
  const { data, error, loading, reload } = useApiData(loadDashboard)
  const [toDeactivate, setToDeactivate] = useState<ParkingSpace | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string>()
  const [notice, setNotice] = useState<string>()

  if (loading && !data) return <LoadingState label="Зареждане на таблото..." />
  if (error != null && !data) return <ErrorState message={translateError(error)} onRetry={reload} />

  const { spaces, received, periodCounts } = data!
  const upcoming = received.filter((r) => groupOf(r) === 'upcoming').length

  const deactivate = async () => {
    if (!toDeactivate || busy) return
    setBusy(true)
    try {
      await parkingSpacesApi.deactivate(toDeactivate.id)
      setNotice(`„${toDeactivate.title}“ е деактивирано и вече не се показва публично.`)
      setActionError(undefined)
    } catch (err) {
      setActionError(translateError(err)) // e.g. upcoming reservations exist
      setNotice(undefined)
    } finally {
      setBusy(false)
      setToDeactivate(null)
      reload()
    }
  }

  const reactivate = async (space: ParkingSpace) => {
    try {
      await parkingSpacesApi.update(space.id, {
        title: space.title,
        description: space.description,
        address: space.address,
        latitude: space.latitude,
        longitude: space.longitude,
        hourlyPrice: space.hourlyPrice,
        isActive: true,
      })
      setNotice(`„${space.title}“ е активирано.`)
      setActionError(undefined)
    } catch (err) {
      setActionError(translateError(err))
      setNotice(undefined)
    }
    reload()
  }

  return (
    <>
      <div className="grid grid-4" style={{ marginBottom: 24 }}>
        <div className="card card-tight stat">
          <span className="value">{spaces.length}</span>
          <span className="label">Паркоместа</span>
        </div>
        <div className="card card-tight stat">
          <span className="value">{spaces.filter((s) => s.isActive).length}</span>
          <span className="label">Активни</span>
        </div>
        <div className="card card-tight stat">
          <span className="value">{upcoming}</span>
          <span className="label">Предстоящи резервации</span>
        </div>
      </div>

      {notice && <Alert kind="success" onClose={() => setNotice(undefined)}>{notice}</Alert>}
      {actionError && <Alert kind="error" onClose={() => setActionError(undefined)}>{actionError}</Alert>}

      <div className="page-header-row page-header">
        <h2 style={{ marginBottom: 0 }}>Моите паркоместа</h2>
        <Link to="/owner/spaces/new" className="btn btn-primary">
          <Plus size={18} aria-hidden="true" /> Ново паркомясто
        </Link>
      </div>

      {spaces.length === 0 ? (
        <EmptyState
          icon={<ParkingSquare size={40} aria-hidden="true" />}
          title="Все още нямате публикувани паркоместа"
          action={
            <Link to="/owner/spaces/new" className="btn btn-primary">
              Публикувай първото си паркомясто
            </Link>
          }
        >
          Добавете адрес и цена, после задайте кога паркомястото е свободно за резервации.
        </EmptyState>
      ) : (
        <div className="stack">
          {spaces.map((space) => {
            const periods = periodCounts.get(space.id) ?? -1
            return (
              <article className="card card-tight res-card" key={space.id}>
                <div>
                  <h3>{space.title}</h3>
                  <div className="res-meta">
                    <span>
                      <MapPin size={15} aria-hidden="true" /> {space.address}
                    </span>
                    <span className="price" style={{ fontSize: '1rem' }}>
                      {formatPrice(space.hourlyPrice)} / час
                    </span>
                  </div>
                  <div className="btn-row" style={{ marginTop: 10 }}>
                    {space.isActive ? <span className="badge badge-green">Активно</span> : <span className="badge badge-amber">Неактивно</span>}
                    {periods === 0 && <span className="badge badge-amber">Без наличност - не може да се резервира</span>}
                    {periods > 0 && <span className="badge badge-blue">{periods} период(а) наличност</span>}
                  </div>
                </div>
                <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                  <Link to={`/owner/spaces/${space.id}/availability`} className="btn btn-secondary btn-sm">
                    <Clock size={15} aria-hidden="true" /> Наличност
                  </Link>
                  <Link to={`/owner/spaces/${space.id}/edit`} className="btn btn-secondary btn-sm">
                    <Pencil size={15} aria-hidden="true" /> Редактирай
                  </Link>
                  {space.isActive && (
                    <Link to={`/parking/${space.id}`} className="btn btn-ghost btn-sm">
                      <Eye size={15} aria-hidden="true" /> Виж
                    </Link>
                  )}
                  {space.isActive ? (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setToDeactivate(space)}>
                      <Power size={15} aria-hidden="true" /> Деактивирай
                    </button>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => reactivate(space)}>
                      <Power size={15} aria-hidden="true" /> Активирай
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {toDeactivate && (
        <ConfirmDialog
          title="Деактивиране на паркомясто"
          confirmLabel="Да, деактивирай"
          danger
          busy={busy}
          onConfirm={deactivate}
          onCancel={() => setToDeactivate(null)}
        >
          <p style={{ marginBottom: 8 }}>
            „{toDeactivate.title}“ ще спре да се показва и да приема нови резервации. Историята на резервациите се запазва.
          </p>
          <p className="muted small" style={{ marginBottom: 0 }}>
            Ако има предстоящи резервации, първо трябва да ги откажете.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}
