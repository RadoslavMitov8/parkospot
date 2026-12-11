// Client-side checks that mirror the backend rules, so users get instant feedback in Bulgarian.
// The backend still validates everything again.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateEmail(email: string): string | undefined {
  if (!email.trim()) return 'Имейлът е задължителен.'
  if (!EMAIL_PATTERN.test(email.trim()) || email.length > 256) return 'Въведете валиден имейл адрес.'
}

/** Backend rule: at least 8 characters, with a lowercase letter, an uppercase letter and a digit. */
export function validatePassword(password: string): string | undefined {
  if (!password) return 'Паролата е задължителна.'
  if (password.length < 8) return 'Паролата трябва да е поне 8 символа.'
  if (password.length > 100) return 'Паролата може да е най-много 100 символа.'
  if (!/[a-z]/.test(password)) return 'Паролата трябва да съдържа малка латинска буква.'
  if (!/[A-Z]/.test(password)) return 'Паролата трябва да съдържа главна латинска буква.'
  if (!/\d/.test(password)) return 'Паролата трябва да съдържа цифра.'
}

export function validateName(value: string, label: string): string | undefined {
  if (!value.trim()) return `${label} е задължително.`
  if (value.trim().length > 100) return `${label} може да е най-много 100 символа.`
}
