export function dateKey(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

export function validDate(value) {
  return /^\d{4}-\d\d-\d\d$/.test(value) &&
    dateKey(new Date(value + 'T12:00:00')) === value;
}

function ordinal(day) {
  return Date.parse(day + 'T00:00:00Z') / 86400000;
}

export function occursOn(plan, day) {
  if (day === plan.day) return true;
  return plan.repeat === 'weekly' && day > plan.day && day <= plan.until &&
    (ordinal(day) - ordinal(plan.day)) % 7 === 0;
}

export function occurrences(plans, day) {
  return plans.filter(plan => occursOn(plan, day)).map(plan => ({ ...plan, occurrence: day }))
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title, 'tr'));
}
