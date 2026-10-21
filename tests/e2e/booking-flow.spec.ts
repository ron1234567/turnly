import { expect, test, type Page } from "@playwright/test";

const run = Date.now();
const pro = { name: "Tamar Golan", email: `tamar-${run}@e2e.test`, slug: `tamar-${run}` };
const client = { name: "Yossi Klein", email: `yossi-${run}@e2e.test` };
const PASSWORD = "e2e-password-1";

/** Fills the sign-up form; navigates to it first unless already there (to keep its ?next=). */
async function register(page: Page, user: { name: string; email: string }, role?: "client" | "pro") {
  if (role) await page.goto(`/en/register${role === "pro" ? "?role=pro" : ""}`);
  await page.getByLabel("Full name", { exact: true }).fill(user.name);
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
}

test("a new professional sets up a page and a client books it", async ({ page }) => {
  // Professional: register, onboard, add a service, publish.
  await register(page, pro, "pro");
  await expect(page).toHaveURL(/\/en\/pro\/onboarding$/);
  await page.getByLabel("Business or display name", { exact: true }).fill("Tamar Golan Nails");
  await page.getByLabel("Page address", { exact: true }).fill(pro.slug);
  await page.locator('select[name="categoryId"]').selectOption({ label: "Beauty & nails" });
  await page.getByLabel("City", { exact: true }).fill("Ramat Gan");
  await page.getByRole("button", { name: "Create my profile" }).click();

  await expect(page).toHaveURL(/\/en\/pro\/services$/);
  await page.getByLabel("Service name", { exact: true }).fill("Gel manicure");
  await page.getByLabel("Duration (minutes)", { exact: true }).fill("60");
  await page.getByLabel("Price", { exact: true }).fill("120");
  await page.getByRole("button", { name: "Add a service" }).click();
  await expect(page.getByText("Gel manicure")).toBeVisible();

  await page.getByRole("link", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Publish my page" }).click();
  await expect(page.getByText("Your page is live")).toBeVisible();
  await logout(page);

  // Client: find the pro, pick the first free time, sign up from the booking page, confirm.
  await page.goto("/en?q=Tamar");
  await page.getByRole("link", { name: /Tamar Golan Nails/ }).click();
  await page.getByRole("link", { name: "Book", exact: true }).click();
  await page.locator('[aria-pressed]:not([disabled])').first().click(); // first date with free times
  const firstTime = page.getByRole("button", { name: /^\d\d:\d\d$/ }).first();
  const time = await firstTime.textContent();
  await firstTime.click();
  await page.getByRole("link", { name: "Log in to book this time" }).click();
  await expect(page).toHaveURL(/\/en\/login\?next=/);
  await page.getByRole("main").getByRole("link", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/en\/register\?next=/);
  await register(page, client);

  // Back on the booking page after sign-up.
  await expect(page.getByRole("heading", { name: "Book Gel manicure" })).toBeVisible();
  await page.locator('[aria-pressed]:not([disabled])').first().click();
  await page.getByRole("button", { name: time! }).click();
  await page.getByLabel(/Notes for the professional/).fill("First visit");
  await page.getByRole("button", { name: "Confirm booking" }).click();

  await expect(page).toHaveURL(/\/en\/account\/bookings\?booked=/);
  await expect(page.getByText("Your appointment is booked.")).toBeVisible();
  await expect(page.getByText(/Gel manicure · Tamar Golan Nails/)).toBeVisible();
  await logout(page);

  // Professional sees the booking with the client's note.
  await page.goto("/en/login");
  await page.getByLabel("Email", { exact: true }).fill(pro.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).last().click();
  await expect(page).toHaveURL(/\/en\/pro$/);
  await expect(page.getByText("Yossi Klein").first()).toBeVisible();
  await expect(page.getByText("First visit")).toBeVisible();
});

test("Hebrew pages render right-to-left", async ({ page }) => {
  await page.goto("/he");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('קובעים את התור הבא בשניות');
  await page.getByRole("link", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("unprefixed URLs redirect to a locale", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/en$/);
});
