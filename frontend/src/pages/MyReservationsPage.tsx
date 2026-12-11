import { Link } from 'react-router-dom'
import { reservationsApi } from '../api/reservations'
import { ReservationList } from '../components/ReservationList'

export function MyReservationsPage() {
  return (
    <div className="container page">
      <div className="page-header">
        <h1>Моите резервации</h1>
        <p>Паркоместата, които сте резервирали като клиент. Времената са по българско време.</p>
      </div>
      <ReservationList
        mode="driver"
        loader={() => reservationsApi.listMine()}
        emptyAction={
          <Link to="/parking" className="btn btn-primary">
            Намери паркомясто
          </Link>
        }
      />
    </div>
  )
}
