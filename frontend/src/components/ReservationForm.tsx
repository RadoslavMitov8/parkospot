import { CalendarCheck, LogIn } from 'lucide-react'
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { reservationsApi } from '../api/reservations'
import { useAuth } from '../context/useAuth'
import type { ParkingSpace, Reservation, ReservationQuote } from '../types/api'
import { formatDuration, formatSofiaDateTime, nowSofiaLocal, SOFIA_TZ } from '../utils/dateTime'
import { translateError, translateReason } from '../utils/errors'
import { formatPrice } from '../utils/format'
import { parseBookingPeriod } from '../utils/reservationPeriod'
import { Alert } from './feedback'
import { Field } from './Field'
import { fieldAria } from './fieldAria'

interface ReservationFormProps {
  space: ParkingSpace
  /** False when the owner has not configured any availability yet. */
  hasAvailability: boolean
}

export function ReservationForm({ space, hasAvailability }: ReservationFormProps) {
  const { user } = useAuth()
  const location = useLocation()

  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [quote, setQuote] = useState<{ key: string; data: ReservationQuote } | null>(null)
  const [periodError, setPeriodError] = useState<string>()
  const [error, setError] = useState<string>()
  const [quoting, setQuoting] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [created, setCreated] = useState<Reservation | null>(null)
  const submitGuard = useRef(false) // blocks a second click before React re-renders the disabled button

  // A quote only counts while the form still shows exactly the period it was requested for.
  const currentKey = `${space.id}|${start}|${end}`
  const activeQuote = quote && quote.key === currentKey ? quote.data : null

  const isOwnSpace = user?.id === space.ownerId
  const unavailable = !space.isActive || !hasAvailability

  const onStartChange = (value: string) => {
    setStart(value)
    // Help the user: if no end was chosen yet, suggest the same day.
    if (!end && value) setEnd(value)
    setCreated(null)
    setError(undefined)
    setPeriodError(undefined)
  }

  const onEndChange = (value: string) => {
    setEnd(value)
    setCreated(null)
    setError(undefined)
    setPeriodError(undefined)
  }

  const requestQuote = async (e: FormEvent) => {
    e.preventDefault()
    setError(undefined)
    setCreated(null)
    const period = parseBookingPeriod(start, end)
    if (!period.ok) {
      setPeriodError(period.message)
      return
    }
    setPeriodError(undefined)
    setQuoting(true)
    try {
      const data = await reservationsApi.quote({
        parkingSpaceId: space.id,
        startTime: period.startIso,
        endTime: period.endIso,
      })
      setQuote({ key: currentKey, data })
    } catch (err) {
      setQuote(null)
      setError(translateError(err))
    } finally {
      setQuoting(false)
    }
  }

  const confirm = async () => {
    if (submitGuard.current || !activeQuote) return
    const period = parseBookingPeriod(start, end)
    if (!period.ok) {
      setPeriodError(period.message)
      return
    }
    submitGuard.current = true
    setSubmitting(true)
    setError(undefined)
    try {
      // The server re-checks availability and recalculates the price: the quote is not a guarantee.
      const reservation = await reservationsApi.create({
        parkingSpaceId: space.id,
        startTime: period.startIso,
        endTime: period.endIso,
      })
      setCreated(reservation)
      setQuote(null)
      setStart('')
      setEnd('')
    } catch (err) {
      setError(translateError(err))
      setQuote(null) // the old quote can no longer be trusted: ask for a new period / new quote
    } finally {
      submitGuard.current = false
      setSubmitting(false)
    }
  }

  if (created) {
    return (
      <div className="card">
        <h2>Резервация</h2>
        <Alert kind="success">
          <strong>Резервацията е потвърдена!</strong>
          <div>
            {formatSofiaDateTime(created.startTime)} - {formatSofiaDateTime(created.endTime)}
          </div>
          <div>Крайна цена: {formatPrice(created.totalPrice)}</div>
        </Alert>
        <div className="btn-row">
          <Link to="/reservations" className="btn btn-primary">
            Към моите резервации
          </Link>
          <button type="button" className="btn btn-secondary" onClick={() => setCreated(null)}>
            Нова резервация
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="card">
      <h2>Резервирайте паркомястото</h2>
      <p className="muted small">
        Всички часове са по българско време ({SOFIA_TZ}). Продължителност: от 30 минути до 7 дни.
      </p>

      {!space.isActive && <Alert kind="warning">Това паркомясто в момента не приема резервации.</Alert>}
      {space.isActive && !hasAvailability && (
        <Alert kind="warning">Собственикът все още не е задал часове, в които паркомястото може да се резервира.</Alert>
      )}
      {isOwnSpace && <Alert kind="info">Това е вашето паркомясто, затова не можете да го резервирате.</Alert>}
      {error && <Alert kind="error">{error}</Alert>}

      <form className="form" onSubmit={requestQuote} noValidate>
        <Field id="start" label="Начало">
          <input
            id="start"
            type="datetime-local"
            value={start}
            min={nowSofiaLocal()}
            onChange={(e) => onStartChange(e.target.value)}
            disabled={unavailable || isOwnSpace}
          />
        </Field>
        <Field id="end" label="Край" error={periodError}>
          <input
            id="end"
            type="datetime-local"
            value={end}
            min={start || nowSofiaLocal()}
            onChange={(e) => onEndChange(e.target.value)}
            disabled={unavailable || isOwnSpace}
            {...fieldAria('end', false, periodError)}
          />
        </Field>
        <button type="submit" className="btn btn-secondary" disabled={unavailable || isOwnSpace || quoting || submitting}>
          {quoting ? 'Изчисляване...' : 'Провери наличност и цена'}
        </button>
      </form>

      {activeQuote && !activeQuote.available && (
        <div style={{ marginTop: 16 }}>
          <Alert kind="warning">{translateReason(activeQuote.reason)}</Alert>
        </div>
      )}

      {activeQuote?.available && (
        <div style={{ marginTop: 16 }}>
          <Alert kind="success">Паркомястото е свободно за избрания период.</Alert>
          <div className="quote-box" aria-live="polite">
            <dl>
              <dt>Начало</dt>
              <dd>{formatSofiaDateTime(activeQuote.startTime)}</dd>
              <dt>Край</dt>
              <dd>{formatSofiaDateTime(activeQuote.endTime)}</dd>
              <dt>Продължителност</dt>
              <dd>{formatDuration(activeQuote.durationMinutes)}</dd>
              <dt>Цена на час</dt>
              <dd>{formatPrice(activeQuote.hourlyPrice)}</dd>
              <dt className="quote-total">Обща цена</dt>
              <dd className="quote-total">{activeQuote.totalPrice === null ? '-' : formatPrice(activeQuote.totalPrice)}</dd>
            </dl>
          </div>
          <p className="muted small" style={{ marginTop: 10 }}>
            Наличността и цената се проверяват отново при потвърждаване.
          </p>
          {user ? (
            <button type="button" className="btn btn-primary btn-lg btn-block" onClick={confirm} disabled={submitting || isOwnSpace}>
              <CalendarCheck size={18} aria-hidden="true" />
              {submitting ? 'Резервиране...' : 'Потвърди резервацията'}
            </button>
          ) : (
            <Link
              to="/login"
              state={{ from: location.pathname }}
              className="btn btn-primary btn-lg btn-block"
            >
              <LogIn size={18} aria-hidden="true" /> Влезте, за да резервирате
            </Link>
          )}
        </div>
      )}
    </div>
  )
}
