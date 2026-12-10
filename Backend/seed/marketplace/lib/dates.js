const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * MINUTE);
const addHours = (date, hours) => new Date(date.getTime() + hours * HOUR);
const addDays = (date, days) => new Date(date.getTime() + days * DAY);

const daysAgo = (days, now = new Date()) => new Date(now.getTime() - days * DAY);

const daysAgoAt = (days, hour, minute = 0, now = new Date()) => {
  const date = daysAgo(days, now);
  date.setUTCHours(hour, minute, 0, 0);
  return date;
};

const clampToNow = (date, now = new Date()) => (date > now ? new Date(now) : date);

module.exports = { MINUTE, HOUR, DAY, addMinutes, addHours, addDays, daysAgo, daysAgoAt, clampToNow };
