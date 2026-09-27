export function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getWeekRange(): {startDate: string; endDate: string; groupBy: string} {
  const today = new Date();
  const dayOfWeek = today.getDay();
  const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - daysToMonday);
  startOfWeek.setHours(0, 0, 0, 0);

  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);
  endOfWeek.setHours(23, 59, 59, 999);

  return {
    startDate: formatDate(startOfWeek),
    endDate: formatDate(endOfWeek),
    groupBy: 'day',
  };
}

export function getMonthRange(): {startDate: string; endDate: string; groupBy: string} {
  const today = new Date();
  const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  return {
    startDate: formatDate(startOfMonth),
    endDate: formatDate(endOfMonth),
    groupBy: 'week',
  };
}

export function getYearRange(): {startDate: string; endDate: string; groupBy: string} {
  const today = new Date();
  const startOfYear = new Date(today.getFullYear(), 0, 1);
  const endOfYear = new Date(today.getFullYear(), 11, 31);
  return {
    startDate: formatDate(startOfYear),
    endDate: formatDate(endOfYear),
    groupBy: 'month',
  };
}

export function formatTimeAgo(value: string | Date | null | undefined): string {
  if (!value) {
    return '';
  }
  const timestamp = value instanceof Date ? value.getTime() : Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    return '';
  }

  const seconds = Math.max(1, Math.floor((Date.now() - timestamp) / 1000));
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);

  const plural = (count: number, unit: string) =>
    `${count} ${unit}${count > 1 ? 's' : ''} ago`;

  if (years > 0) {
    return plural(years, 'year');
  }
  if (months > 0) {
    return plural(months, 'month');
  }
  if (weeks > 0) {
    return plural(weeks, 'week');
  }
  if (days > 0) {
    return plural(days, 'day');
  }
  if (hours > 0) {
    return plural(hours, 'hour');
  }
  if (minutes > 0) {
    return plural(minutes, 'minute');
  }
  return `${seconds} sec ago`;
}

export function daysUntil(value: string | Date | null | undefined): number | null {
  if (!value) {
    return null;
  }
  const timestamp = value instanceof Date ? value.getTime() : Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    return null;
  }
  return Math.ceil((timestamp - Date.now()) / 86400000);
}
