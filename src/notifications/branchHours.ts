import type { BranchDetails, BranchWorkingHour, DayOfWeekName, UpdateBranchInput } from '../api/branches'
import type { RestaurantWorkingHours } from '../api/types'
import { DAYS_OF_WEEK } from '../api/branches'

// Open / closed from the branch schedule the API already returns

const MINUTES_PER_DAY = 24 * 60

export type LocalClock = { dayIndex: number; minutes: number }

export function localClock(now: Date, timeZone: string): LocalClock | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now)
    const weekday = parts.find((part) => part.type === 'weekday')?.value as DayOfWeekName | undefined
    const hour = Number(parts.find((part) => part.type === 'hour')?.value)
    const minute = Number(parts.find((part) => part.type === 'minute')?.value)
    const dayIndex = weekday ? DAYS_OF_WEEK.indexOf(weekday) : -1
    if (dayIndex < 0 || !Number.isFinite(hour) || !Number.isFinite(minute)) return null
    return { dayIndex, minutes: hour * 60 + minute }
  } catch {
    return null
  }
}

export function toMinutes(time: string | null): number | null {
  if (!time) return null
  const match = /^(\d{1,2}):(\d{2})/.exec(time)
  if (!match) return null
  const value = Number(match[1]) * 60 + Number(match[2])
  return value >= 0 && value <= MINUTES_PER_DAY ? value : null
}

/** Formats a 24-hour time string ("16:00" or "16:00:00") into 12-hour AM/PM ("04:00 PM" / "04:00 م"). */
export function format12HourTime(value: string | null | undefined, lang: 'ar' | 'en'): string {
  const match = /^(\d{1,2}):(\d{2})/.exec((value ?? '').trim())
  if (!match) return '--:--'
  const h24 = Number(match[1])
  const minute = Number(match[2])
  if (!Number.isFinite(h24) || !Number.isFinite(minute) || h24 < 0 || h24 > 23 || minute < 0 || minute > 59) {
    return '--:--'
  }
  const period = h24 >= 12 ? (lang === 'ar' ? 'م' : 'PM') : lang === 'ar' ? 'ص' : 'AM'
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`
}

type Window = { start: number; end: number }

// The window a day opens, in minutes from that day's midnight; end may pass 24h
function windowOf(hour: BranchWorkingHour | undefined): Window | null {
  if (!hour || hour.isClosed) return null
  const start = toMinutes(hour.openTime)
  const close = toMinutes(hour.closeTime)
  if (start === null || close === null) return null
  const overnight = hour.closesNextDay || close <= start
  return { start, end: overnight ? close + MINUTES_PER_DAY : close }
}

function hoursFor(branch: BranchDetails, dayIndex: number) {
  const day = DAYS_OF_WEEK[((dayIndex % 7) + 7) % 7]
  return branch.workingHours.find((hour) => hour.dayOfWeek === day)
}

export function hasSchedule(branch: BranchDetails): boolean {
  return branch.workingHours.some((hour) => windowOf(hour) !== null)
}

export function isWithinHours(branch: BranchDetails, clock: LocalClock): boolean {
  const today = windowOf(hoursFor(branch, clock.dayIndex))
  if (today && clock.minutes >= today.start && clock.minutes < today.end) return true
  const yesterday = windowOf(hoursFor(branch, clock.dayIndex - 1))
  return Boolean(yesterday && yesterday.end > MINUTES_PER_DAY && clock.minutes + MINUTES_PER_DAY < yesterday.end)
}

/** Next opening within a week as { daysAhead, minutes }, or null. */
export function nextOpening(branch: BranchDetails, clock: LocalClock): { daysAhead: number; minutes: number; dayIndex: number } | null {
  for (let ahead = 0; ahead <= 7; ahead += 1) {
    const window = windowOf(hoursFor(branch, clock.dayIndex + ahead))
    if (!window) continue
    if (ahead === 0 && window.start <= clock.minutes) continue
    return { daysAhead: ahead, minutes: window.start % MINUTES_PER_DAY, dayIndex: (((clock.dayIndex + ahead) % 7) + 7) % 7 }
  }
  return null
}

// The branch that drives the dot
export function pickStatusBranch(branches: BranchDetails[]): BranchDetails | null {
  const active = branches.filter((branch) => branch.isActive)
  return active.find((branch) => branch.isPrimary) ?? active[0] ?? null
}

export type BranchPresence =
  | { kind: 'unknown' }
  | { kind: 'open' }
  | { kind: 'closed'; reopens: { daysAhead: number; minutes: number; dayIndex: number } | null }

export function branchPresence(branch: BranchDetails | null, now: Date, timeZone: string | null): BranchPresence {
  if (!branch || !timeZone || !hasSchedule(branch)) return { kind: 'unknown' }
  const clock = localClock(now, timeZone)
  if (!clock) return { kind: 'unknown' }
  if (branch.status === 'Open' && isWithinHours(branch, clock)) return { kind: 'open' }
  return { kind: 'closed', reopens: branch.status === 'Open' ? nextOpening(branch, clock) : null }
}

export function resolveBranchTimeZone(timeZoneId: string | null): string {
  if (timeZoneId) return timeZoneId
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo'
  } catch {
    return 'Africa/Cairo'
  }
}

function formatClockHHmm(minutes: number): string {
  const clamped = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  const h = String(Math.floor(clamped / 60)).padStart(2, '0')
  const m = String(clamped % 60).padStart(2, '0')
  return `${h}:${m}`
}

function normalizeHour(hour: BranchWorkingHour): BranchWorkingHour {
  return hour.isClosed
    ? { dayOfWeek: hour.dayOfWeek, isClosed: true, openTime: null, closeTime: null, closesNextDay: false }
    : {
        dayOfWeek: hour.dayOfWeek,
        isClosed: false,
        openTime: hour.openTime ? hour.openTime.slice(0, 5) : null,
        closeTime: hour.closeTime ? hour.closeTime.slice(0, 5) : null,
        closesNextDay: hour.closesNextDay,
      }
}

/** Whether a branch is actively accepting orders right now based on both status and workingHours. */
export function isBranchOpenNow(
  branch: BranchDetails | null,
  timeZoneId: string | null,
  now = new Date(),
): boolean {
  if (!branch || !branch.isActive || branch.status !== 'Open') return false
  if (!hasSchedule(branch)) return true
  const clock = localClock(now, resolveBranchTimeZone(timeZoneId))
  if (!clock) return true
  return isWithinHours(branch, clock)
}

/**
 * Builds the minimal PATCH payload needed to open a branch right now, including
 * adjusting today's working hours if the current local time falls outside them.
 */
export function buildOpenBranchNowPatch(
  branch: BranchDetails,
  timeZoneId: string | null,
  now = new Date(),
): UpdateBranchInput {
  const tz = resolveBranchTimeZone(timeZoneId)
  const clock = localClock(now, tz)
  if (!clock || !hasSchedule(branch) || isWithinHours(branch, clock)) {
    return { status: 'Open' }
  }

  const todayName = DAYS_OF_WEEK[clock.dayIndex]
  const nowTime = formatClockHHmm(clock.minutes)
  const lateNight = clock.minutes >= 23 * 60 + 55
  const fullWeek = DAYS_OF_WEEK.map((day) => {
    const found = branch.workingHours.find((entry) => entry.dayOfWeek === day)
    return found
      ? normalizeHour(found)
      : { dayOfWeek: day, isClosed: true, openTime: null, closeTime: null, closesNextDay: false }
  })

  const updatedWeek = fullWeek.map((entry) => {
    if (entry.dayOfWeek !== todayName) return entry
    const openMin = toMinutes(entry.openTime)
    const closeMin = toMinutes(entry.closeTime)
    if (entry.isClosed || openMin === null || closeMin === null) {
      return lateNight
        ? { dayOfWeek: todayName, isClosed: false, openTime: nowTime, closeTime: '02:00', closesNextDay: true }
        : { dayOfWeek: todayName, isClosed: false, openTime: nowTime, closeTime: '23:59', closesNextDay: false }
    }
    if (clock.minutes < openMin) {
      return {
        dayOfWeek: todayName,
        isClosed: false,
        openTime: nowTime,
        closeTime: entry.closeTime,
        closesNextDay: entry.closesNextDay,
      }
    }
    return lateNight
      ? { dayOfWeek: todayName, isClosed: false, openTime: entry.openTime, closeTime: '02:00', closesNextDay: true }
      : { dayOfWeek: todayName, isClosed: false, openTime: entry.openTime, closeTime: '23:59', closesNextDay: false }
  })

  return { status: 'Open', workingHours: updatedWeek }
}

const WEEKDAY_NAMES: readonly DayOfWeekName[] = [
  'Saturday',
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
]

/** Normalizes localized AM/PM strings ("01:00 م") or "HH:mm:ss" into "HH:mm" for <input type="time">. */
export function normalizeTimeInput(raw: string | null | undefined, fallback = '09:00'): string {
  const value = (raw ?? '').trim()
  if (!value) return fallback
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(am|pm|ص|م))?$/i.exec(value)
  if (!match) return fallback
  let hour = Number(match[1])
  const minute = Number(match[2])
  const meridiem = match[3]?.toLowerCase()
  if (minute < 0 || minute > 59) return fallback
  if (meridiem === 'am' || meridiem === 'ص') {
    if (hour < 1 || hour > 12) return fallback
    if (hour === 12) hour = 0
  } else if (meridiem === 'pm' || meridiem === 'م') {
    if (hour < 1 || hour > 12) return fallback
    if (hour !== 12) hour += 12
  } else if (hour < 0 || hour > 23) {
    return fallback
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function extractSettingsHoursFromBranch(
  branch: BranchDetails,
  fallback: RestaurantWorkingHours,
): Pick<RestaurantWorkingHours, 'weekdaysFrom' | 'weekdaysTo' | 'fridayFrom' | 'fridayTo'> {
  const weekday = branch.workingHours.find(
    (h) => WEEKDAY_NAMES.includes(h.dayOfWeek) && !h.isClosed && h.openTime && h.closeTime,
  )
  const friday = branch.workingHours.find(
    (h) => h.dayOfWeek === 'Friday' && !h.isClosed && h.openTime && h.closeTime,
  )
  return {
    weekdaysFrom: normalizeTimeInput(weekday?.openTime, normalizeTimeInput(fallback.weekdaysFrom, '11:00')),
    weekdaysTo: normalizeTimeInput(weekday?.closeTime, normalizeTimeInput(fallback.weekdaysTo, '03:00')),
    fridayFrom: normalizeTimeInput(friday?.openTime, normalizeTimeInput(fallback.fridayFrom, '13:00')),
    fridayTo: normalizeTimeInput(friday?.closeTime, normalizeTimeInput(fallback.fridayTo, '04:00')),
  }
}

export function buildBranchHoursFromSettings(
  hours: Pick<RestaurantWorkingHours, 'weekdaysFrom' | 'weekdaysTo' | 'fridayFrom' | 'fridayTo'>,
): BranchWorkingHour[] {
  const wFrom = normalizeTimeInput(hours.weekdaysFrom, '11:00')
  const wTo = normalizeTimeInput(hours.weekdaysTo, '03:00')
  const fFrom = normalizeTimeInput(hours.fridayFrom, '13:00')
  const fTo = normalizeTimeInput(hours.fridayTo, '04:00')

  const wFromMin = toMinutes(wFrom) ?? 660
  const wToMin = toMinutes(wTo) ?? 180
  const fFromMin = toMinutes(fFrom) ?? 780
  const fToMin = toMinutes(fTo) ?? 240

  return DAYS_OF_WEEK.map((dayOfWeek) => {
    const isFri = dayOfWeek === 'Friday'
    const openTime = isFri ? fFrom : wFrom
    const closeTime = isFri ? fTo : wTo
    const closesNextDay = isFri ? fToMin <= fFromMin : wToMin <= wFromMin
    return {
      dayOfWeek,
      isClosed: false,
      openTime,
      closeTime,
      closesNextDay,
    }
  })
}
