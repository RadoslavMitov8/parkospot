import { SearchX } from 'lucide-react'
import { useMemo, useState } from 'react'
import { parkingSpacesApi } from '../api/parkingSpaces'
import { EmptyState, ErrorState, LoadingState } from '../components/feedback'
import { Field } from '../components/Field'
import { ParkingCard } from '../components/ParkingCard'
import { useApiData } from '../hooks/useApiData'
import { translateError } from '../utils/errors'
import { CURRENCY_SYMBOL, parseDecimal } from '../utils/format'

type Sort = 'newest' | 'priceAsc' | 'priceDesc'

export function ParkingListPage() {
  const { data, error, loading, reload } = useApiData(() => parkingSpacesApi.listActive())
  const [search, setSearch] = useState('')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [sort, setSort] = useState<Sort>('newest')

  const filtered = useMemo(() => {
    const text = search.trim().toLowerCase()
    const min = parseDecimal(minPrice)
    const max = parseDecimal(maxPrice)
    const list = (data ?? []).filter(
      (s) =>
        (!text || s.title.toLowerCase().includes(text) || s.address.toLowerCase().includes(text)) &&
        (Number.isNaN(min) || s.hourlyPrice >= min) &&
        (Number.isNaN(max) || s.hourlyPrice <= max),
    )
    if (sort === 'priceAsc') list.sort((a, b) => a.hourlyPrice - b.hourlyPrice)
    if (sort === 'priceDesc') list.sort((a, b) => b.hourlyPrice - a.hourlyPrice)
    return list // "newest" keeps the API order (newest first)
  }, [data, search, minPrice, maxPrice, sort])

  const hasFilters = search.trim() !== '' || minPrice.trim() !== '' || maxPrice.trim() !== ''
  const resetFilters = () => {
    setSearch('')
    setMinPrice('')
    setMaxPrice('')
  }

  return (
    <div className="container page">
      <div className="page-header">
        <h1>Паркоместа</h1>
        <p>Разгледайте свободните паркоместа. Не е нужна регистрация, за да търсите.</p>
      </div>

      <form className="card card-tight filters" role="search" onSubmit={(e) => e.preventDefault()} style={{ marginBottom: 24 }}>
        <Field id="search" label="Търсене по име или адрес">
          <input id="search" type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="напр. Витошка" />
        </Field>
        <Field id="minPrice" label={`Цена от (${CURRENCY_SYMBOL}/час)`}>
          <input id="minPrice" type="text" inputMode="decimal" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
        </Field>
        <Field id="maxPrice" label={`Цена до (${CURRENCY_SYMBOL}/час)`}>
          <input id="maxPrice" type="text" inputMode="decimal" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
        </Field>
        <Field id="sort" label="Подреждане">
          <select id="sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="newest">Най-нови</option>
            <option value="priceAsc">Цена: от ниска към висока</option>
            <option value="priceDesc">Цена: от висока към ниска</option>
          </select>
        </Field>
      </form>

      {loading && <LoadingState label="Зареждане на паркоместата..." />}
      {!loading && error != null && <ErrorState message={translateError(error)} onRetry={reload} />}

      {!loading && !error && (data ?? []).length === 0 && (
        <EmptyState icon={<SearchX size={40} aria-hidden="true" />} title="Няма публикувани паркоместа">
          В момента няма активни паркоместа. Опитайте отново по-късно.
        </EmptyState>
      )}

      {!loading && !error && (data ?? []).length > 0 && (
        <>
          <p className="muted" aria-live="polite">
            Намерени: {filtered.length} от {(data ?? []).length}
          </p>
          {filtered.length === 0 ? (
            <EmptyState
              icon={<SearchX size={40} aria-hidden="true" />}
              title="Няма резултати"
              action={
                hasFilters ? (
                  <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                    Изчисти филтрите
                  </button>
                ) : undefined
              }
            >
              Няма паркоместа, които отговарят на търсенето ви.
            </EmptyState>
          ) : (
            <div className="grid grid-3">
              {filtered.map((space) => (
                <ParkingCard key={space.id} space={space} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
