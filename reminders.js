const esc = (value) =>
  String(value || "")
    .replaceAll("\\", "\\\\")
    .replaceAll("\n", "\\n")
    .replaceAll(",", "\\,")
    .replaceAll(";", "\\;");
export function calendarFile(plan) {
  const date = plan.day.replaceAll("-", ""),
    clock = (s) => s.replace(":", "") + "00";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//FamilyOS//Planner//TR",
    "BEGIN:VEVENT",
    "UID:" + plan.id + "@familyos",
    "DTSTAMP:" +
      new Date()
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d{3}/, ""),
    plan.start
      ? "DTSTART:" + date + "T" + clock(plan.start)
      : "DTSTART;VALUE=DATE:" + date,
    "SUMMARY:" + esc(plan.title),
  ];
  if (plan.end) lines.push("DTEND:" + date + "T" + clock(plan.end));
  if (plan.repeat === "weekly")
    lines.push(
      "RRULE:FREQ=WEEKLY;COUNT=" +
        (1 +
          Math.floor(
            (Date.parse(plan.until) - Date.parse(plan.day)) / 604800000,
          )),
    );
  if (plan.remind)
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:" + esc(plan.title),
      "TRIGGER:-PT" + Number(plan.remind) + "M",
      "END:VALARM",
    );
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
export function downloadReminder(plan) {
  const url = URL.createObjectURL(
    new Blob([calendarFile(plan)], { type: "text/calendar;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "familyos.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
