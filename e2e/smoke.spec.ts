import { expect, test } from "@playwright/test";

test("the home page loads with navigation and no errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(/Crystal Tavern/i);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});

test("responses carry the security headers", async ({ request }) => {
  const response = await request.get("/");
  const headers = response.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
});

test("a visitor can reach the streamer application and is asked to sign in", async ({ page }) => {
  await page.goto("/streamers");
  await page
    .getByRole("link", { name: /Become a streamer/i })
    .first()
    .click();
  await expect(page).toHaveURL(/\/streamers\/apply/);
  await expect(page.getByText("Sign in to apply")).toBeVisible();
});

test("private pages send visitors to sign in", async ({ page }) => {
  await page.goto("/messages");
  await expect(page).toHaveURL(/\/auth/);
});

for (const path of ["/blog", "/forum", "/about", "/help", "/privacy", "/terms"]) {
  test(`${path} opens`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading").first()).toBeVisible();
  });
}

test("unknown pages show a not-found page", async ({ page }) => {
  await page.goto("/this-page-does-not-exist");
  await expect(page.getByText(/not found|404/i).first()).toBeVisible();
});

test("the help page search narrows the answers", async ({ page }) => {
  await page.goto("/help");
  // Type only after React has taken over the page.
  await page.waitForLoadState("networkidle");
  await page.getByRole("searchbox", { name: "Search the questions" }).fill("become streamer");
  await expect(page.getByText("How do I become a streamer or content creator?")).toBeVisible();
  await expect(page.getByText("How do I delete my account?")).toHaveCount(0);
  await page.getByRole("searchbox", { name: "Search the questions" }).fill("qwertyuiop");
  await expect(page.getByText("No answers found")).toBeVisible();
});

test("the streamer search works from the home page and can be shared as a link", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const search = { name: "Search streamers by game, style or name" };
  await page.getByRole("searchbox", search).fill("qwertyuiop");
  await page.getByRole("searchbox", search).press("Enter");
  await expect(page).toHaveURL(/\/streamers\?q=qwertyuiop/);
  await expect(page.getByText("No one matches this search")).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page).toHaveURL(/\/streamers$/);
  await expect(page.getByText("No one matches this search")).toHaveCount(0);
});

test("seasonal snow can be turned off and stays off", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-28T12:00:00"));
  await page.goto("/about");
  const snow = page.locator("canvas[data-snowfall]");
  await expect(snow).toBeVisible();
  // The privacy banner covers the footer until it's answered.
  await page.getByRole("button", { name: "Necessary only" }).click();
  await page.getByRole("button", { name: "Turn snow off" }).click();
  await expect(snow).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Let it snow" })).toBeVisible();
  await expect(snow).toHaveCount(0);
});

test("there is no snow outside the season or with reduced motion", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-28T12:00:00"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/about");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("canvas[data-snowfall]")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator("canvas[data-snowfall]")).toBeVisible();
  await page.clock.setFixedTime(new Date("2027-01-10T12:00:00"));
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(page.locator("canvas[data-snowfall]")).toHaveCount(0);
});
