// Shared by the build (football-tips.mjs) and the browser (football-filter.mjs).
export const SHOW_FIRST = 20;   // rows before "Show all"

/** "Today", "Tomorrow", "Yesterday" or "Saturday". The browser redoes this, as the page can be a day old by then. */
export const dayName = (date, today) => ({ 0: 'Today', 1: 'Tomorrow', '-1': 'Yesterday' })[Math.round((Date.parse(date) - Date.parse(today)) / 864e5)]
  ?? new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });

/** For the date list: "Today" or "Thu 24 Dec". */
export const dateOption = (date, today) => {
  const name = dayName(date, today);
  return /^(Today|Tomorrow|Yesterday)$/.test(name) ? name
    : new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
};
