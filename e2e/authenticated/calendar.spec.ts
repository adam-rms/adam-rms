import { blockOtherSites } from "../offline";
import { login } from "../fixtures";
import { dbQuery, expect, test } from "../tenants";

// Issue #410: on a phone a week's label was printed over the number of its first day
test("week labels don't cover the day numbers on a phone", async ({ page, tenants: { a, password } }) => {
  const [original] = dbQuery<{ config: string | null; weeks: string | null }>(
    "SELECT instances_calendarConfig config, instances_weekStartDates weeks FROM instances WHERE instances_id = ?", [a.instanceId],
  );
  const monday = new Date();
  monday.setUTCDate(15 - ((new Date(Date.UTC(monday.getUTCFullYear(), monday.getUTCMonth(), 15)).getUTCDay() + 6) % 7));
  dbQuery("UPDATE instances SET instances_calendarConfig = ?, instances_weekStartDates = ? WHERE instances_id = ?", [
    JSON.stringify({ useCustomWeekNumbers: true }), JSON.stringify({ [monday.toISOString().slice(0, 10)]: "Week 1" }), a.instanceId,
  ]);
  try {
    await blockOtherSites(page.context());
    await login(page, a.users.full.email, password);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/instances/calendar.php", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".fc-daygrid-week-number", { hasText: "Week 1" })).toBeVisible();
    const overlaps = await page.locator(".fc-daygrid-day:has(.fc-daygrid-week-number)").evaluateAll((days) =>
      days.map((day) => {
        const label = day.querySelector(".fc-daygrid-week-number")!.getBoundingClientRect();
        const number = day.querySelector(".fc-daygrid-day-number")!.getBoundingClientRect();
        return label.right > number.left && label.bottom > number.top + 1 && label.top < number.bottom - 1;
      }),
    );
    expect(overlaps.length).toBeGreaterThan(3);
    expect(overlaps).not.toContain(true);
  } finally {
    dbQuery("UPDATE instances SET instances_calendarConfig = ?, instances_weekStartDates = ? WHERE instances_id = ?", [original.config, original.weeks, a.instanceId]);
  }
});
