import { ApiError } from '../api/client'

// Bulgarian texts for the machine-readable "code" values sent by the backend.
const CODE_MESSAGES: Record<string, string> = {
  Overlap: 'Паркоместото вече е резервирано за част от избрания период. Моля, изберете друго време.',
  OutsideAvailability: 'Избраният период е извън часовете, в които собственикът отдава паркоместото.',
  SpaceInactive: 'Това паркомясто в момента не приема резервации.',
  InPast: 'Началото на резервацията трябва да е в бъдещето.',
  InvalidPeriod: 'Краят на резервацията трябва да е след началото.',
  InvalidDuration: 'Резервацията трябва да е с продължителност от 30 минути до 7 дни.',
  OwnSpace: 'Не можете да резервирате собственото си паркомясто.',
  Busy: 'Паркоместото е заето в момента, моля, опитайте отново след малко.',
  AlreadyCancelled: 'Тази резервация вече е отказана.',
  CannotCancel: 'Резервации, които вече са започнали, не могат да бъдат отказвани.',
  ExistingReservations:
    'Има предстоящи резервации, които тази промяна би засегнала. Първо откажете тези резервации.',
  AvailabilityOverlap: 'Този период се припокрива с вече зададен период в същия ден.',
}

export type ErrorContext = 'login' | 'register' | 'general'

/** Turns any error into a short, user-friendly Bulgarian message. Never shows raw server details. */
export function translateError(error: unknown, context: ErrorContext = 'general'): string {
  if (!(error instanceof ApiError)) return 'Възникна неочаквана грешка. Моля, опитайте отново.'

  if (error.code && CODE_MESSAGES[error.code]) return CODE_MESSAGES[error.code]

  switch (error.status) {
    case 0:
      return 'Няма връзка със сървъра. Проверете интернет връзката си и опитайте отново.'
    case 400:
      return 'Данните не са валидни. Моля, проверете въведеното и опитайте отново.'
    case 401:
      return context === 'login' ? 'Невалиден имейл или парола.' : 'Сесията ви е изтекла. Моля, влезте отново.'
    case 403:
      return 'Нямате права да извършите това действие.'
    case 404:
      return 'Търсеният ресурс не е намерен.'
    case 409:
      return context === 'register'
        ? 'Вече съществува акаунт с този имейл.'
        : 'Действието не може да бъде изпълнено заради конфликт с текущите данни.'
    default:
      return 'Сървърът върна грешка. Моля, опитайте отново по-късно.'
  }
}

/** True if the error means the requested record does not exist (or is hidden from this user). */
export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}

/** Bulgarian text for a reason code returned by the quote endpoint (e.g. "Overlap"). */
export function translateReason(code: string | null): string {
  return (code && CODE_MESSAGES[code]) || 'Паркоместото не е налично за избрания период.'
}
