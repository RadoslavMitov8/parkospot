import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Alert } from '../components/feedback'
import { Field } from '../components/Field'
import { fieldAria } from '../components/fieldAria'
import { useAuth } from '../context/useAuth'
import { translateError } from '../utils/errors'
import { validateEmail, validateName, validatePassword } from '../utils/validation'

type RegisterRole = 'Driver' | 'Owner'
type Errors = Partial<Record<'firstName' | 'lastName' | 'email' | 'password', string>>

export function RegisterPage() {
  const { user, register } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()

  // The home page links here with ?role=owner for "publish a parking space".
  const [role, setRole] = useState<RegisterRole>(params.get('role') === 'owner' ? 'Owner' : 'Driver')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [error, setError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)

  if (user && !submitting) return <Navigate to="/" replace />

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    const found: Errors = {
      firstName: validateName(firstName, 'Името'),
      lastName: validateName(lastName, 'Фамилията'),
      email: validateEmail(email),
      password: validatePassword(password),
    }
    setErrors(found)
    setError(undefined)
    if (Object.values(found).some(Boolean)) return

    setSubmitting(true)
    try {
      await register({ email: email.trim(), password, firstName: firstName.trim(), lastName: lastName.trim(), role })
      // New owners go straight to the place where they publish their first space.
      navigate(role === 'Owner' ? '/owner' : '/parking', { replace: true })
    } catch (err) {
      setError(translateError(err, 'register'))
      setSubmitting(false)
    }
  }

  return (
    <div className="container page">
      <div className="auth-wrap">
        <div className="page-header">
          <h1>Създаване на акаунт</h1>
          <p>Безплатна регистрация. Изберете как ще използвате ParkingShare.</p>
        </div>
        <div className="card">
          {error && <Alert kind="error">{error}</Alert>}
          <form className="form" onSubmit={onSubmit} noValidate>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label" style={{ fontWeight: 600, color: 'var(--navy)', marginBottom: 8 }}>
                Как ще използвате платформата?
              </legend>
              <div className="choice-cards">
                <label className="choice">
                  <input type="radio" name="role" value="Driver" checked={role === 'Driver'} onChange={() => setRole('Driver')} />
                  <strong>Шофьор</strong>
                  <span>Търся паркомясто и искам да го резервирам.</span>
                </label>
                <label className="choice">
                  <input type="radio" name="role" value="Owner" checked={role === 'Owner'} onChange={() => setRole('Owner')} />
                  <strong>Собственик</strong>
                  <span>Имам паркомясто и искам да го отдавам. Мога да резервирам и чужди места.</span>
                </label>
              </div>
            </fieldset>

            <div className="form-row">
              <Field id="firstName" label="Име" error={errors.firstName}>
                <input
                  id="firstName"
                  type="text"
                  autoComplete="given-name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  {...fieldAria('firstName', false, errors.firstName)}
                />
              </Field>
              <Field id="lastName" label="Фамилия" error={errors.lastName}>
                <input
                  id="lastName"
                  type="text"
                  autoComplete="family-name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  {...fieldAria('lastName', false, errors.lastName)}
                />
              </Field>
            </div>
            <Field id="email" label="Имейл" error={errors.email}>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                {...fieldAria('email', false, errors.email)}
              />
            </Field>
            <Field
              id="password"
              label="Парола"
              hint="Поне 8 символа, с малка буква, главна буква и цифра."
              error={errors.password}
            >
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                {...fieldAria('password', true, errors.password)}
              />
            </Field>
            <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
              {submitting ? 'Създаване...' : 'Създай акаунт'}
            </button>
          </form>
          <p className="muted" style={{ marginTop: 18, marginBottom: 0 }}>
            Вече имате акаунт? <Link to="/login">Влезте</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
