import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { parkingSpacesApi } from '../api/parkingSpaces'
import { Alert, EmptyState, ErrorState, LoadingState } from '../components/feedback'
import { Field } from '../components/Field'
import { fieldAria } from '../components/fieldAria'
import { useApiData } from '../hooks/useApiData'
import type { ParkingSpace } from '../types/api'
import { isNotFound, translateError } from '../utils/errors'
import { CURRENCY_SYMBOL, mapLink } from '../utils/format'
import { splitCoordinatePair, validateSpaceForm } from '../utils/spaceValidation'
import type { SpaceFormErrors, SpaceFormValues } from '../utils/spaceValidation'

const EMPTY: SpaceFormValues = {
  title: '',
  description: '',
  address: '',
  hourlyPrice: '',
  latitude: '',
  longitude: '',
  isActive: true,
}

function toValues(space: ParkingSpace): SpaceFormValues {
  return {
    title: space.title,
    description: space.description ?? '',
    address: space.address,
    hourlyPrice: String(space.hourlyPrice),
    latitude: String(space.latitude),
    longitude: String(space.longitude),
    isActive: space.isActive,
  }
}

/** Route /owner/spaces/new (create) and /owner/spaces/:id/edit (edit). */
export function SpaceFormPage() {
  const { id } = useParams()
  return id ? <EditSpace key={id} spaceId={Number(id)} /> : <SpaceForm />
}

function EditSpace({ spaceId }: { spaceId: number }) {
  const { data, error, loading, reload } = useApiData(() => parkingSpacesApi.get(spaceId))

  if (loading) return <LoadingState label="Зареждане..." />
  if (isNotFound(error)) {
    return (
      <EmptyState title="Паркомястото не е намерено">
        <Link to="/owner">Назад към таблото</Link>
      </EmptyState>
    )
  }
  if (error != null || !data) return <ErrorState message={translateError(error)} onRetry={reload} />
  return <SpaceForm space={data} />
}

function SpaceForm({ space }: { space?: ParkingSpace }) {
  const navigate = useNavigate()
  const [values, setValues] = useState<SpaceFormValues>(space ? toValues(space) : EMPTY)
  const [errors, setErrors] = useState<SpaceFormErrors>({})
  const [error, setError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)

  const set = <K extends keyof SpaceFormValues>(key: K, value: SpaceFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }))

  // Pasting "42.6977, 23.3219" (as copied from a map) fills both coordinate fields.
  const onCoordinate = (key: 'latitude' | 'longitude', text: string) => {
    const pair = splitCoordinatePair(text)
    if (pair) setValues((v) => ({ ...v, ...pair }))
    else set(key, text)
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    const result = validateSpaceForm(values)
    setErrors(result.errors)
    setError(undefined)
    if (!result.request) return

    setSubmitting(true)
    try {
      if (space) {
        await parkingSpacesApi.update(space.id, result.request)
        navigate('/owner', { replace: true })
      } else {
        const created = await parkingSpacesApi.create(result.request)
        // A new space cannot be booked until it has availability: send the owner there next.
        navigate(`/owner/spaces/${created.id}/availability?new=1`, { replace: true })
      }
    } catch (err) {
      setError(translateError(err))
      setSubmitting(false)
    }
  }

  const lat = Number(values.latitude.replace(',', '.'))
  const lon = Number(values.longitude.replace(',', '.'))
  const canPreview = values.latitude.trim() !== '' && values.longitude.trim() !== '' && Number.isFinite(lat) && Number.isFinite(lon)

  return (
    <div className="card" style={{ maxWidth: 760 }}>
      <h2>{space ? 'Редакция на паркомясто' : 'Ново паркомясто'}</h2>
      {error && <Alert kind="error">{error}</Alert>}
      <form className="form" onSubmit={onSubmit} noValidate>
        <Field id="title" label="Заглавие" hint="Кратко име, например „Гараж до Южен парк“." error={errors.title}>
          <input id="title" type="text" value={values.title} onChange={(e) => set('title', e.target.value)} maxLength={150} {...fieldAria('title', true, errors.title)} />
        </Field>
        <Field id="address" label="Адрес" error={errors.address}>
          <input id="address" type="text" value={values.address} onChange={(e) => set('address', e.target.value)} maxLength={300} {...fieldAria('address', false, errors.address)} />
        </Field>
        <Field id="description" label="Описание (по избор)" hint="Покрито ли е, как се влиза, размер на мястото, ограничения." error={errors.description}>
          <textarea id="description" value={values.description} onChange={(e) => set('description', e.target.value)} maxLength={2000} {...fieldAria('description', true, errors.description)} />
        </Field>
        <Field id="hourlyPrice" label={`Цена на час (${CURRENCY_SYMBOL})`} hint="От 0,01 до 10 000, най-много 2 цифри след запетаята." error={errors.hourlyPrice}>
          <input id="hourlyPrice" type="text" inputMode="decimal" value={values.hourlyPrice} onChange={(e) => set('hourlyPrice', e.target.value)} {...fieldAria('hourlyPrice', true, errors.hourlyPrice)} />
        </Field>

        <fieldset style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 16 }}>
          <legend style={{ fontWeight: 600, color: 'var(--navy)', padding: '0 6px' }}>Местоположение на картата</legend>
          <details style={{ marginBottom: 14 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--blue-dark)' }}>Как да намеря координатите?</summary>
            <ol className="small muted" style={{ paddingLeft: 20 }}>
              <li>
                Отворете <a href="https://www.openstreetmap.org" target="_blank" rel="noopener noreferrer">openstreetmap.org</a> или Google Maps.
              </li>
              <li>Намерете паркомястото и натиснете върху него с десния бутон на мишката (на телефон - задръжте пръста си).</li>
              <li>Копирайте двете числа, например <strong>42.6977, 23.3219</strong>, и ги поставете в полето „Географска ширина“ - ще се разпределят автоматично.</li>
            </ol>
          </details>
          <div className="form-row">
            <Field id="latitude" label="Географска ширина" hint="от -90 до 90" error={errors.latitude}>
              <input id="latitude" type="text" inputMode="decimal" value={values.latitude} onChange={(e) => onCoordinate('latitude', e.target.value)} {...fieldAria('latitude', true, errors.latitude)} />
            </Field>
            <Field id="longitude" label="Географска дължина" hint="от -180 до 180" error={errors.longitude}>
              <input id="longitude" type="text" inputMode="decimal" value={values.longitude} onChange={(e) => onCoordinate('longitude', e.target.value)} {...fieldAria('longitude', true, errors.longitude)} />
            </Field>
          </div>
          {canPreview && (
            <a href={mapLink(lat, lon)} target="_blank" rel="noopener noreferrer" className="small">
              Провери местоположението на картата
            </a>
          )}
        </fieldset>

        {space && (
          <label className="checkbox">
            <input type="checkbox" checked={values.isActive} onChange={(e) => set('isActive', e.target.checked)} />
            <span>
              Активно (показва се публично и приема резервации)
              {space.isActive && !values.isActive && (
                <span className="muted small"> - ако има предстоящи резервации, деактивирането ще бъде отказано.</span>
              )}
            </span>
          </label>
        )}

        <div className="btn-row">
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Запазване...' : space ? 'Запази промените' : 'Създай паркомясто'}
          </button>
          <Link to="/owner" className="btn btn-secondary">
            Отказ
          </Link>
        </div>
      </form>
    </div>
  )
}
