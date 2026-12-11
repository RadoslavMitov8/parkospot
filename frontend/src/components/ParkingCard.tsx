import { MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ParkingSpace } from '../types/api'
import { formatPrice } from '../utils/format'

function preview(text: string | null, max = 110): string {
  if (!text) return 'Няма добавено описание.'
  return text.length > max ? `${text.slice(0, max).trimEnd()}...` : text
}

export function ParkingCard({ space }: { space: ParkingSpace }) {
  return (
    <article className="card parking-card">
      <h3>{space.title}</h3>
      <div className="address">
        <MapPin size={16} aria-hidden="true" />
        <span>{space.address}</span>
      </div>
      <p className="desc">{preview(space.description)}</p>
      <div className="card-footer">
        <div className="price">
          {formatPrice(space.hourlyPrice)} <small>/ час</small>
        </div>
        <Link to={`/parking/${space.id}`} className="btn btn-primary btn-sm" aria-label={`Детайли за ${space.title}`}>
          Детайли
        </Link>
      </div>
    </article>
  )
}
