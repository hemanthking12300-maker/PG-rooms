export const SHARING_TYPES = [
  { value: '1-Sharing', label: '1-Sharing (Private)', capacity: 1 },
  { value: '2-Sharing', label: '2-Sharing (Twin)', capacity: 2 },
  { value: '3-Sharing', label: '3-Sharing (Triple)', capacity: 3 },
  { value: '4-Sharing', label: '4-Sharing (Quad)', capacity: 4 },
  { value: '5-Sharing', label: '5-Sharing (Dorm)', capacity: 5 },
];

export const STAY_DURATIONS = ['1 Day', '1 Week', '1 Month', '1 Year'];

export const DURATION_PRICE_KEY = {
  '1 Day': 'price_day',
  '1 Week': 'price_week',
  '1 Month': 'price_month',
  '1 Year': 'price_year',
};

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function getTodayDateString() {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function parseDateParts(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const match = DATE_RE.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function daysInMonth(year, month1To12) {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function calculateLeavingDate(joiningDateStr, stayDuration) {
  const parts = parseDateParts(joiningDateStr);
  if (!parts) return '';

  switch (stayDuration) {
    case '1 Day': {
      const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
      return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
    }
    case '1 Week': {
      const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 7));
      return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
    }
    case '1 Month': {
      let targetYear = parts.year;
      let targetMonth = parts.month + 1;
      if (targetMonth > 12) {
        targetMonth = 1;
        targetYear += 1;
      }
      const maxDay = daysInMonth(targetYear, targetMonth);
      const targetDay = Math.min(parts.day, maxDay);
      return `${targetYear}-${pad2(targetMonth)}-${pad2(targetDay)}`;
    }
    case '1 Year': {
      const targetYear = parts.year + 1;
      const maxDay = daysInMonth(targetYear, parts.month);
      const targetDay = Math.min(parts.day, maxDay);
      return `${targetYear}-${pad2(parts.month)}-${pad2(targetDay)}`;
    }
    default:
      return '';
  }
}

export function formatDisplayDate(dateStr) {
  const parts = parseDateParts(dateStr);
  if (!parts) return dateStr || '—';
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return d.toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDaysRemainingLabel(booking) {
  if (!booking) return '—';
  if (booking.stay_phase === 'COMPLETED' || Number(booking.days_remaining) === 0) {
    return '0 days (Ended)';
  }
  if (booking.stay_phase === 'UPCOMING') {
    return `Starts in ${booking.starts_in_days}d (${booking.days_remaining}d stay)`;
  }
  return `${booking.days_remaining} day${Number(booking.days_remaining) === 1 ? '' : 's'} left`;
}
