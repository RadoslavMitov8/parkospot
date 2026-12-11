import { SearchX } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/feedback'

export function NotFoundPage() {
  return (
    <div className="container page">
      <EmptyState
        icon={<SearchX size={40} aria-hidden="true" />}
        title="Страницата не е намерена"
        action={
          <Link to="/" className="btn btn-primary">
            Към началото
          </Link>
        }
      >
        Адресът, който търсите, не съществува.
      </EmptyState>
    </div>
  )
}
