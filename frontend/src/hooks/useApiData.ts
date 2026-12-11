import { useCallback, useEffect, useState } from 'react'

interface State<T> {
  data: T | null
  error: unknown
  loading: boolean
}

/**
 * Loads data when the component mounts and exposes reload(). Pages that depend on a route parameter are
 * rendered with key={id}, so changing the id remounts the page and loads fresh data.
 */
export function useApiData<T>(loader: () => Promise<T>) {
  const [state, setState] = useState<State<T>>({ data: null, error: null, loading: true })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    loader().then(
      (data) => !cancelled && setState({ data, error: null, loading: false }),
      (error) => !cancelled && setState((s) => ({ data: s.data, error, loading: false })),
    )
    return () => {
      cancelled = true
    }
    // The loader is intentionally only re-run through reload(), never because its identity changed.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [tick])

  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }))
    setTick((t) => t + 1)
  }, [])

  return { ...state, reload }
}
