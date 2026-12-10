import { test } from 'node:test';
import assert from 'node:assert/strict';
import { occurrences, occursOn, validDate } from '../calendar.js';

test('weekly dates cross daylight saving and end inclusively', () => {
  const plan = { day: '2026-03-22', until: '2026-04-05', repeat: 'weekly' };
  for (const day of ['2026-03-22', '2026-03-29', '2026-04-05']) assert.ok(occursOn(plan, day));
  for (const day of ['2026-03-15', '2026-03-30', '2026-04-12']) assert.ok(!occursOn(plan, day));
});
test('validates dates and sorts occurrences without mutating source plans', () => {
  assert.ok(validDate('2028-02-29'));
  assert.ok(!validDate('2026-02-29'));
  const a = { title: 'Ders', start: '10:00', day: '2026-12-01', until: '2026-12-31', repeat: 'weekly' };
  const b = { title: 'Sınav', start: '09:00', day: '2026-12-08', repeat: 'none' };
  assert.deepEqual(occurrences([a, b], '2026-12-08').map(x => x.title), ['Sınav', 'Ders']);
  assert.equal(a.day, '2026-12-01');
});
