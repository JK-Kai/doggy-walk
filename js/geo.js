// Open/closed logic. Always the city's time, never the device's offset.
const clocks = new Map();

function clockFor(timeZone) {
  if (!clocks.has(timeZone)) {
    clocks.set(timeZone, new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
    }));
  }
  return clocks.get(timeZone);
}

/** The city's wall clock: minutes since midnight, and today and tomorrow as "MM-DD". */
function cityTime(city, now) {
  const parts = clockFor(city.timezone).formatToParts(now);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  const day = (offset) => new Date(Date.UTC(get('year'), get('month') - 1, get('day') + offset))
    .toISOString().slice(5, 10);
  return { minutes: get('hour') * 60 + get('minute'), today: day(0), tomorrow: day(1) };
}

// Dates are inclusive "MM-DD". A range may wrap the new year; without dates it is all year.
const covers = ({ from = '01-01', to = '12-31' }, day) => (
  from <= to ? day >= from && day <= to : day >= from || day <= to);

const toMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

function timeLabel(time) {
  const hour = Number(time.slice(0, 2));
  const minute = time.slice(3);
  return `${hour % 12 || 12}${minute === '00' ? '' : `:${minute}`} ${hour % 24 < 12 ? 'am' : 'pm'}`;
}

const monthName = (day) => new Date(`2000-${day}T00:00:00Z`)
  .toLocaleString('en-CA', { month: 'long', timeZone: 'UTC' });

// A place's own hours replace the city's, even on days they don't cover.
const hoursFor = (place, city) => place.hours ?? (place.type === 'off' ? city.default_hours : undefined);

// The day's [start, end] periods in order, or undefined when the hours aren't known.
const periodsOn = (hours, day) => hours?.find((range) => covers(range, day))?.open;

/** Returns { open, label }, or null for on-leash parks with no listed hours. */
export function openStatus(place, city, now = new Date()) {
  if (place.closed) return { open: false, label: `Closed: ${place.closed}` };
  const { minutes, today, tomorrow } = cityTime(city, now);
  const hours = hoursFor(place, city);
  if (!hours) {
    if (place.type === 'on') return null;
    if (place.type === 'rink' && city.rink_season) {
      const open = covers(city.rink_season, today);
      return { open, label: open ? 'In season' : `Closed until ${monthName(city.rink_season.from)}` };
    }
  }
  const periods = periodsOn(hours, today);
  if (!periods) return { open: false, label: 'Check posted hours' };
  const current = periods.find(([start, end]) => minutes >= toMinutes(start) && minutes < toMinutes(end));
  if (current) return { open: true, label: `Open till ${timeLabel(current[1])}` };
  const next = periods.find(([start]) => toMinutes(start) > minutes) ?? periodsOn(hours, tomorrow)?.[0];
  return { open: false, label: next ? `Opens ${timeLabel(next[0])}` : 'Closed' };
}

/** The "Leash rule" tile, from the same hours as openStatus. */
export function leashRule(place, city, now = new Date()) {
  if (place.type === 'on') return 'Leash required';
  if (place.closed) return 'Closed for now';
  const hours = hoursFor(place, city);
  if (!hours && place.type === 'rink' && city.rink_season) {
    const { from, to } = city.rink_season;
    return `Off-leash ${monthName(from)}–${monthName(to)}`;
  }
  const periods = periodsOn(hours, cityTime(city, now).today);
  if (!periods) return 'Off-leash, check posted hours';
  if (!periods.length) return 'Closed today';
  return `Off-leash ${periods.map(([start, end]) => `${timeLabel(start)}–${timeLabel(end)}`).join(', ')}`;
}
