import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Alert } from '../components/feedback'
import { Field } from '../components/Field'
import { fieldAria } from '../components/fieldAria'
import { useAuth } from '../context/useAuth'
import { translateError } from '../utils/errors'
import { validateEmail } from '../utils/validation'

export function LoginPage() {
  const { user, login, sessionExpired, clearSessionExpired } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [emailError, setEmailError] = useState<string>()
  const [passwordError, setPasswordError] = useState<string>()
  const [error, setError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)

  if (user && !submitting) return <Navigate to={from} replace />

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    const eErr = validateEmail(email)
    const pErr = password ? undefined : 'Паролата е задължителна.'
    setEmailError(eErr)
    setPasswordError(pErr)
    setError(undefined)
    if (eErr || pErr) return

    setSubmitting(true)
    try {
      await login({ email: email.trim(), password })
      navigate(from, { replace: true })
    } catch (err) {
      setError(translateError(err, 'login'))
      setSubmitting(false)
    }
  }

  return (
    <div className="container page">
      <div className="auth-wrap">
        <div className="page-header">
          <h1>Вход</h1>
          <p>Влезте в акаунта си, за да резервирате паркомясто или да управлявате вашите.</p>
        </div>
        <div className="card">
          {sessionExpired && (
            <Alert kind="warning" onClose={clearSessionExpired}>
              Сесията ви изтече. Моля, влезте отново.
            </Alert>
          )}
          {error && <Alert kind="error">{error}</Alert>}
          <form className="form" onSubmit={onSubmit} noValidate>
            <Field id="email" label="Имейл" error={emailError}>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                {...fieldAria('email', false, emailError)}
              />
            </Field>
            <Field id="password" label="Парола" error={passwordError}>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                {...fieldAria('password', false, passwordError)}
              />
            </Field>
            <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
              {submitting ? 'Влизане...' : 'Вход'}
            </button>
          </form>
          <p className="muted" style={{ marginTop: 18, marginBottom: 0 }}>
            Нямате акаунт? <Link to="/register">Регистрирайте се</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
