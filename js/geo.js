// Open/closed logic. Always Winnipeg time, never the device's offset.
const winnipegClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Winnipeg', month: 'numeric', hour: 'numeric', hourCycle: 'h23',
});

// Returns { open, label }, or null for on-leash parks, which have no listed hours.
export function openStatus(place, now = new Date()) {
  const parts = winnipegClock.formatToParts(now);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  if (place.type === 'off') {
    const open = get('hour') >= 7 && get('hour') < 23;
    return { open, label: open ? 'Open till 11 pm' : 'Opens 7 am' };
  }
  if (place.type === 'rink') {
    const open = get('month') >= 4 && get('month') <= 11;
    return { open, label: open ? 'In season' : 'Closed until April' };
  }
  return null;
}
