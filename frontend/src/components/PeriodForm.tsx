import { useState } from 'react'
import type { FormEvent } from 'react'

interface PeriodFormProps {
  /** "HH:mm" */
  initialStart?: string
  /** "HH:mm" or "24:00" */
  initialEnd?: string
  submitLabel: string
  onSubmit: (startTime: string, endTime: string) => Promise<void>
  onCancel: () => void
  idPrefix: string
}

/** Start/end time of one availability period. "До края на деня" sends the backend's 24:00 value. */
export function PeriodForm({ initialStart = '08:00', initialEnd = '18:00', submitLabel, onSubmit, onCancel, idPrefix }: PeriodFormProps) {
  const [start, setStart] = useState(initialStart)
  const [end, setEnd] = useState(initialEnd === '24:00' ? '' : initialEnd)
  const [untilMidnight, setUntilMidnight] = useState(initialEnd === '24:00')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const endValue = untilMidnight ? '24:00' : end
    if (!start || !endValue) {
      setError('Изберете начален и краен час.')
      return
    }
    if (start >= endValue) {
      setError('Началният час трябва да е преди крайния.')
      return
    }
    setError(undefined)
    setBusy(true)
    try {
      await onSubmit(start, endValue)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="inline-form" onSubmit={submit} noValidate style={{ marginTop: 8 }}>
      <div className="field">
        <label htmlFor={`${idPrefix}-start`}>От</label>
        <input id={`${idPrefix}-start`} type="time" value={start} onChange={(e) => setStart(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-end`}>До</label>
        <input id={`${idPrefix}-end`} type="time" value={end} disabled={untilMidnight} onChange={(e) => setEnd(e.target.value)} />
      </div>
      <label className="checkbox" style={{ paddingBottom: 10 }}>
        <input type="checkbox" checked={untilMidnight} onChange={(e) => setUntilMidnight(e.target.checked)} />
        <span>До края на деня (24:00)</span>
      </label>
      <div className="btn-row" style={{ paddingBottom: 2 }}>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          {submitLabel}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel} disabled={busy}>
          Отказ
        </button>
      </div>
      {error && (
        <span className="error" role="alert" style={{ flexBasis: '100%', color: 'var(--red)', fontSize: '0.85rem' }}>
          {error}
        </span>
      )}
    </form>
  )
}
