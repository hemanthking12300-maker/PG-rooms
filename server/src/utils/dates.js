const SHARING_TYPE_CAPACITIES = {
  '1-Sharing': 1,
  '2-Sharing': 2,
  '3-Sharing': 3,
  '4-Sharing': 4,
  '5-Sharing': 5,
};

const VALID_SHARING_TYPES = Object.keys(SHARING_TYPE_CAPACITIES);
const VALID_STAY_DURATIONS = ['1 Day', '1 Week', '1 Month', '1 Year'];

const DURATION_PRICE_COLUMN = {
  '1 Day': 'price_day',
  '1 Week': 'price_week',
  '1 Month': 'price_month',
  '1 Year': 'price_year',
};

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatUtcDate(date) {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

function getTodayDateString() {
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

function isValidDateString(dateStr) {
  return parseDateParts(dateStr) !== null;
}

function daysInMonth(year, month1To12) {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

function addDays(dateStr, days) {
  const parts = parseDateParts(dateStr);
  if (!parts) throw new Error(`Invalid date string: ${dateStr}`);
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return formatUtcDate(d);
}

/**
 * Calculates leaving date from a YYYY-MM-DD joining date and stay duration.
 * - 1 Day  => +1 calendar day
 * - 1 Week => +7 calendar days
 * - 1 Month => +1 calendar month, clamping to month-end (e.g. Jan 31 -> Feb 28 / Feb 29 in leap year)
 * - 1 Year => +1 calendar year, clamping Feb 29 -> Feb 28 in non-leap year
 */
function calculateLeavingDate(joiningDateStr, stayDuration) {
  const parts = parseDateParts(joiningDateStr);
  if (!parts) {
    throw new Error('Invalid joining date format. Expected YYYY-MM-DD.');
  }

  switch (stayDuration) {
    case '1 Day':
      return addDays(joiningDateStr, 1);
    case '1 Week':
      return addDays(joiningDateStr, 7);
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
      throw new Error(`Unsupported stay duration: ${stayDuration}`);
  }
}

function diffDays(startStr, endStr) {
  const p1 = parseDateParts(startStr);
  const p2 = parseDateParts(endStr);
  if (!p1 || !p2) return 0;
  const ms1 = Date.UTC(p1.year, p1.month - 1, p1.day);
  const ms2 = Date.UTC(p2.year, p2.month - 1, p2.day);
  return Math.round((ms2 - ms1) / 86400000);
}

function computeStayMetrics(joiningDateStr, leavingDateStr, todayStr = getTodayDateString()) {
  if (!isValidDateString(joiningDateStr) || !isValidDateString(leavingDateStr)) {
    return {
      days_remaining: 0,
      starts_in_days: 0,
      total_days: 0,
      stay_phase: 'ACTIVE',
    };
  }

  const totalDays = Math.max(1, diffDays(joiningDateStr, leavingDateStr));

  if (todayStr >= leavingDateStr) {
    return {
      days_remaining: 0,
      starts_in_days: 0,
      total_days: totalDays,
      stay_phase: 'COMPLETED',
    };
  }

  if (todayStr < joiningDateStr) {
    return {
      days_remaining: diffDays(joiningDateStr, leavingDateStr),
      starts_in_days: diffDays(todayStr, joiningDateStr),
      total_days: totalDays,
      stay_phase: 'UPCOMING',
    };
  }

  return {
    days_remaining: Math.max(0, diffDays(todayStr, leavingDateStr)),
    starts_in_days: 0,
    total_days: totalDays,
    stay_phase: 'ACTIVE',
  };
}

module.exports = {
  SHARING_TYPE_CAPACITIES,
  VALID_SHARING_TYPES,
  VALID_STAY_DURATIONS,
  DURATION_PRICE_COLUMN,
  getTodayDateString,
  isValidDateString,
  addDays,
  calculateLeavingDate,
  diffDays,
  computeStayMetrics,
};
