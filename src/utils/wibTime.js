export const WIB_TIMEZONE = 'Asia/Jakarta';

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function getWibParts(dateInput) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: WIB_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    parts[part.type] = part.value;
  }
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour,
    minute: parts.minute,
    second: parts.second,
    weekdayIdx: weekdayMap[parts.weekday] ?? 0,
  };
}

export function formatWibClock(nowMs) {
  const p = getWibParts(new Date(nowMs));
  return `${p.hour}:${p.minute}:${p.second}`;
}

export function formatWibFullDate(nowMs) {
  const p = getWibParts(new Date(nowMs));
  return `${DAY_NAMES[p.weekdayIdx]}, ${p.day} ${MONTH_NAMES[p.month - 1]} ${p.year}`;
}

export function formatDeadlineWib(isoString) {
  const p = getWibParts(isoString);
  return `${DAY_NAMES[p.weekdayIdx]}, ${p.day} ${MONTH_NAMES[p.month - 1]} ${p.year} • ${p.hour}:${p.minute} WIB`;
}

export function getWibDayAndMinutes(nowMs) {
  const p = getWibParts(new Date(nowMs));
  const dayOrder = p.weekdayIdx === 0 ? 7 : p.weekdayIdx;
  const totalMinutes = Number(p.hour) * 60 + Number(p.minute);
  return {
    dayOrder,
    dayName: DAY_NAMES[p.weekdayIdx],
    totalMinutes,
  };
}

export function toWibDateTimeLocal(isoString) {
  if (!isoString) return '';
  const p = getWibParts(isoString);
  const mm = String(p.month).padStart(2, '0');
  const dd = String(p.day).padStart(2, '0');
  return `${p.year}-${mm}-${dd}T${p.hour}:${p.minute}`;
}

export function getCountdownInfo(deadlineIso, nowMs) {
  const targetMs = new Date(deadlineIso).getTime();
  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  const isExpired = diffSec < 0;
  const absSec = Math.abs(diffSec);

  const days = Math.floor(absSec / 86400);
  const hours = Math.floor((absSec % 86400) / 3600);
  const minutes = Math.floor((absSec % 3600) / 60);
  const seconds = absSec % 60;

  let label;
  if (!isExpired) {
    if (days > 0) {
      label = `Sisa ${days}h ${hours}j`;
    } else if (hours > 0) {
      label = `Sisa ${hours}j ${minutes}m`;
    } else if (minutes > 0) {
      label = `Sisa ${minutes}m ${seconds}d`;
    } else {
      label = `Sisa ${seconds}d`;
    }
  } else {
    if (days > 0) {
      label = `Berakhir ${days} hari lalu`;
    } else if (hours > 0) {
      label = `Berakhir ${hours} jam lalu`;
    } else if (minutes > 0) {
      label = `Berakhir ${minutes} menit lalu`;
    } else {
      label = 'Baru saja berakhir';
    }
  }

  return {
    diffSec,
    isExpired,
    isUrgent: !isExpired && diffSec < 86400,
    isCritical: !isExpired && diffSec < 10800,
    label,
  };
}
