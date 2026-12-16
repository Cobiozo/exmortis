const POLISH_TIMEZONE = 'Europe/Warsaw';

export interface EventTimeInfo {
  primaryTime: string;     // "20:00"
  primaryLabel: string;    // "CET" or "CEST"
  localTime: string | null;  // "14:00" or null if same zone
  localLabel: string | null; // "EST" or null
  isDifferentZone: boolean;
}

/**
 * Get the UTC offset in minutes for a given timezone at a specific date.
 */
function getTimezoneOffset(date: Date, timeZone: string): number {
  const utcStr = date.toLocaleString('en-US', { timeZone: 'UTC' });
  const tzStr = date.toLocaleString('en-US', { timeZone });
  return (new Date(tzStr).getTime() - new Date(utcStr).getTime()) / 60000;
}

/**
 * Format time in a specific timezone using Intl.DateTimeFormat.
 */
function formatTimeInZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('pl-PL', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
    hour12: false,
  }).format(date);
}

/**
 * Get the short timezone abbreviation (e.g. CET, CEST, EST, PST).
 */
function getTimezoneAbbr(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZoneName: 'short',
      timeZone,
    }).formatToParts(date);
    const tzPart = parts.find(p => p.type === 'timeZoneName');
    return tzPart?.value || '';
  } catch {
    return '';
  }
}

/**
 * Format event time with dual timezone display.
 * Shows Polish time as primary, and user's local time in parentheses if different.
 * 
 * Examples:
 *   Same zone:     "20:00"
 *   Different zone: "20:00 CET (14:00 EST)"
 */
/**
 * Format duration in minutes to human-readable string.
 * Examples: 45 → "45 min", 60 → "1h", 65 → "1h 05min", 185 → "3h 05min"
 */
/**
 * Polish plural form helper.
 * 1 → 'one', 2-4 (except 12-14) → 'few', rest → 'many'
 */
export function getPolishPluralForm(count: number): 'one' | 'few' | 'many' {
  if (count === 1) return 'one';
  const lastTwo = count % 100;
  const lastOne = count % 10;
  if (lastOne >= 2 && lastOne <= 4 && (lastTwo < 12 || lastTwo > 14)) return 'few';
  return 'many';
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${String(m).padStart(2, '0')}min` : `${h}h`;
}

export function formatEventTime(
  date: Date | string,
  userTimezone: string = POLISH_TIMEZONE
): EventTimeInfo {
  const eventDate = typeof date === 'string' ? new Date(date) : date;
  
  // Get Polish time (always the primary)
  const primaryTime = formatTimeInZone(eventDate, POLISH_TIMEZONE);
  const primaryLabel = getTimezoneAbbr(eventDate, POLISH_TIMEZONE);
  
  // Compare UTC offsets at the event's specific date/time
  const polishOffset = getTimezoneOffset(eventDate, POLISH_TIMEZONE);
  const userOffset = getTimezoneOffset(eventDate, userTimezone);
  
  // If offsets match, zones are effectively the same at this moment
  if (polishOffset === userOffset) {
    return {
      primaryTime,
      primaryLabel,
      localTime: null,
      localLabel: null,
      isDifferentZone: false,
    };
  }
  
  // Different zone - show both times
  const localTime = formatTimeInZone(eventDate, userTimezone);
  const localLabel = getTimezoneAbbr(eventDate, userTimezone);
  
  return {
    primaryTime,
    primaryLabel,
    localTime,
    localLabel,
    isDifferentZone: true,
  };
}
