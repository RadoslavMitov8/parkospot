import type { AvailabilityPeriod } from '../types/api'
import { WEEK_DAYS } from '../utils/format'

function describe(period: AvailabilityPeriod): string {
  return period.startTime === '00:00' && period.endTime === '24:00' ? 'Цял ден' : `${period.startTime} - ${period.endTime}`
}

/** Read-only weekly schedule, Monday first. */
export function AvailabilityTable({ periods }: { periods: AvailabilityPeriod[] }) {
  return (
    <table className="week-table">
      <caption className="sr-only">Седмично работно време на паркомястото</caption>
      <tbody>
        {WEEK_DAYS.map((day) => {
          const dayPeriods = periods
            .filter((p) => p.dayOfWeek === day.value)
            .sort((a, b) => a.startTime.localeCompare(b.startTime))
          return (
            <tr key={day.value}>
              <th scope="row">{day.label}</th>
              <td>
                {dayPeriods.length === 0 ? (
                  <span className="muted">Не се отдава</span>
                ) : (
                  dayPeriods.map((p) => <div key={p.id}>{describe(p)}</div>)
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
