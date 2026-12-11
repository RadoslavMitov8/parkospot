import { reservationsApi } from '../api/reservations'
import { ReservationList } from '../components/ReservationList'

export function OwnerReservationsPage() {
  return (
    <>
      <div className="page-header">
        <h2 style={{ fontSize: '1.6rem' }}>Получени резервации</h2>
        <p>
          Резервации, направени от шофьори за <strong>вашите</strong> паркоместа. Резервациите, които сами сте направили
          като клиент, са в „Моите резервации“.
        </p>
      </div>
      <ReservationList mode="owner" loader={() => reservationsApi.listForOwner()} />
    </>
  )
}
