import { CalendarCheck, ParkingSquare, Search, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { parkingSpacesApi } from '../api/parkingSpaces'
import { EmptyState, ErrorState, LoadingState } from '../components/feedback'
import { ParkingCard } from '../components/ParkingCard'
import { useApiData } from '../hooks/useApiData'
import { translateError } from '../utils/errors'

const STEPS = [
  { icon: Search, title: 'Намерете място', text: 'Разгледайте свободните паркоместа и изберете най-подходящото по адрес и цена.' },
  { icon: CalendarCheck, title: 'Изберете време', text: 'Посочете начало и край. Цената и наличността се изчисляват веднага.' },
  { icon: ParkingSquare, title: 'Паркирайте спокойно', text: 'Потвърдете резервацията и мястото е ваше за избрания период.' },
]

export function HomePage() {
  const { data, error, loading, reload } = useApiData(() => parkingSpacesApi.listActive())
  const latest = (data ?? []).slice(0, 3)

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div>
            <h1>Паркомясто, когато имате нужда. Доход, когато не го ползвате.</h1>
            <p className="lead">
              ParkingShare свързва шофьори, които търсят паркинг, със собственици на свободни паркоместа. Резервирайте
              за часове или дни и плащайте точно за времето, което ползвате.
            </p>
            <div className="btn-row">
              <Link to="/parking" className="btn btn-primary btn-lg">
                <Search size={18} aria-hidden="true" /> Намери паркомясто
              </Link>
              <Link to="/register?role=owner" className="btn btn-secondary btn-lg">
                Публикувай паркомясто
              </Link>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <h3 style={{ marginBottom: 14 }}>Резервация за минути</h3>
            <div className="stack">
              {STEPS.map((s, i) => (
                <div className="step" key={s.title}>
                  <span className="step-number">{i + 1}</span>
                  <div>
                    <strong style={{ color: 'var(--navy)' }}>{s.title}</strong>
                    <div className="muted small">{s.text}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2>Как работи</h2>
          <div className="grid grid-3" style={{ marginTop: 20 }}>
            {STEPS.map(({ icon: Icon, title, text }) => (
              <div className="card" key={title}>
                <Icon size={28} aria-hidden="true" style={{ color: 'var(--blue)', marginBottom: 10 }} />
                <h3>{title}</h3>
                <p className="muted" style={{ marginBottom: 0 }}>
                  {text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="container">
          <div className="page-header-row page-header">
            <div>
              <h2>Налични паркоместа</h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                Най-новите публикации от нашата база данни.
              </p>
            </div>
            <Link to="/parking" className="btn btn-secondary">
              Всички паркоместа
            </Link>
          </div>

          {loading && <LoadingState label="Зареждане на паркоместата..." />}
          {!loading && error != null && <ErrorState message={translateError(error)} onRetry={reload} />}
          {!loading && !error && latest.length === 0 && (
            <EmptyState
              icon={<ParkingSquare size={40} aria-hidden="true" />}
              title="Все още няма публикувани паркоместа"
              action={
                <Link to="/register?role=owner" className="btn btn-primary">
                  Публикувайте първото
                </Link>
              }
            >
              Бъдете първият собственик, който предлага паркомясто в ParkingShare.
            </EmptyState>
          )}
          {!loading && !error && latest.length > 0 && (
            <div className="grid grid-3">
              {latest.map((space) => (
                <ParkingCard key={space.id} space={space} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="card" style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <Wallet size={32} aria-hidden="true" style={{ color: 'var(--blue)', flex: 'none' }} />
              <div>
                <h3 style={{ marginBottom: 4 }}>Имате свободно паркомясто?</h3>
                <p className="muted" style={{ marginBottom: 0 }}>
                  Задайте цена и работно време, а ние ще управляваме резервациите, без застъпвания.
                </p>
              </div>
            </div>
            <Link to="/register?role=owner" className="btn btn-primary">
              Станете собственик
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
