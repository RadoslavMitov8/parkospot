import { ArrowLeft, ExternalLink, MapPin, User, Wallet } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { availabilityApi, parkingSpacesApi } from '../api/parkingSpaces'
import { AvailabilityTable } from '../components/AvailabilityTable'
import { EmptyState, ErrorState, LoadingState } from '../components/feedback'
import { ReservationForm } from '../components/ReservationForm'
import { useApiData } from '../hooks/useApiData'
import { isNotFound, translateError } from '../utils/errors'
import { formatPrice, mapLink } from '../utils/format'

export function ParkingDetailsPage() {
  const { id } = useParams()
  const spaceId = Number(id)
  // key={id}: opening another space remounts the page and loads its data.
  return <ParkingDetails key={id} spaceId={spaceId} />
}

function ParkingDetails({ spaceId }: { spaceId: number }) {
  const { data, error, loading, reload } = useApiData(async () => {
    const [space, availability] = await Promise.all([parkingSpacesApi.get(spaceId), availabilityApi.get(spaceId)])
    return { space, availability }
  })

  if (loading) return <div className="container page"><LoadingState label="Зареждане на паркомястото..." /></div>

  if (!Number.isInteger(spaceId) || isNotFound(error)) {
    return (
      <div className="container page">
        <EmptyState
          title="Паркомястото не е намерено"
          action={
            <Link to="/parking" className="btn btn-primary">
              Към всички паркоместа
            </Link>
          }
        >
          То може да е премахнато или да не е налично за публично разглеждане.
        </EmptyState>
      </div>
    )
  }

  if (error != null || !data) {
    return <div className="container page"><ErrorState message={translateError(error)} onRetry={reload} /></div>
  }

  const { space, availability } = data
  const hasAvailability = availability.periods.length > 0

  return (
    <div className="container page">
      <Link to="/parking" className="btn btn-ghost btn-sm" style={{ marginBottom: 12 }}>
        <ArrowLeft size={16} aria-hidden="true" /> Всички паркоместа
      </Link>

      <div className="two-col">
        <div className="stack">
          <div className="card">
            <div className="page-header-row" style={{ marginBottom: 8 }}>
              <h1 style={{ marginBottom: 0 }}>{space.title}</h1>
              {!space.isActive && <span className="badge badge-amber">Неактивно</span>}
            </div>
            <ul className="detail-list" style={{ marginBottom: 20 }}>
              <li>
                <MapPin size={18} aria-hidden="true" />
                <span>{space.address}</span>
              </li>
              <li>
                <Wallet size={18} aria-hidden="true" />
                <span className="price">
                  {formatPrice(space.hourlyPrice)} <small>/ час</small>
                </span>
              </li>
              <li>
                <User size={18} aria-hidden="true" />
                <span>Собственик: {space.ownerName || 'не е посочен'}</span>
              </li>
            </ul>
            <h2>Описание</h2>
            <p style={{ whiteSpace: 'pre-line' }}>{space.description || 'Собственикът не е добавил описание.'}</p>
            <a
              className="btn btn-secondary btn-sm"
              href={mapLink(space.latitude, space.longitude)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={16} aria-hidden="true" /> Виж на картата
            </a>
          </div>

          <div className="card">
            <h2>Кога е свободно</h2>
            <p className="muted small">Седмично работно време, по българско време. Заетите часове се проверяват при резервация.</p>
            {hasAvailability ? (
              <AvailabilityTable periods={availability.periods} />
            ) : (
              <p className="muted" style={{ marginBottom: 0 }}>
                Собственикът все още не е задал работно време.
              </p>
            )}
          </div>
        </div>

        <ReservationForm space={space} hasAvailability={hasAvailability} />
      </div>
    </div>
  )
}
