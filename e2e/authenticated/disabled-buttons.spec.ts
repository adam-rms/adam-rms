import { test, expect } from "../fixtures";

// Issue #818: at Bootstrap's 65% a disabled button was hard to tell from one that works
test("disabled buttons are clearly fainter than ones that can be pressed", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const opacities = await page.evaluate(() => {
    const opacity = (html: string) => {
      const holder = document.createElement("div");
      holder.innerHTML = html;
      document.body.appendChild(holder);
      const value = Number(getComputedStyle(holder.firstElementChild!).opacity);
      holder.remove();
      return value;
    };
    return {
      enabled: opacity('<button class="btn btn-success">Add</button>'),
      disabledButton: opacity('<button class="btn btn-success" disabled>Add</button>'),
      disabledLink: opacity('<a class="btn btn-success disabled" href="#">Add</a>'),
    };
  });
  expect(opacities.enabled).toBe(1);
  expect(opacities.disabledButton).toBeLessThanOrEqual(0.4);
  expect(opacities.disabledLink).toBeLessThanOrEqual(0.4);
});
