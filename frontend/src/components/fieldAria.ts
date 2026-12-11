/** aria attributes for an input that has a hint and/or an error. */
export function fieldAria(id: string, hasHint: boolean, error?: string) {
  const ids = [hasHint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ')
  return { 'aria-invalid': error ? true : undefined, 'aria-describedby': ids || undefined }
}
