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

test("a professional can book another professional, but not themselves", async ({ page }) => {
  // Seeded barber (prisma/seed.ts).
  await page.goto("/en/login");
  await page.getByLabel("Email", { exact: true }).fill("avi@demo.test");
  await page.getByLabel("Password", { exact: true }).fill("demo1234");
  await page.getByRole("button", { name: "Log in" }).last().click();
  await expect(page).toHaveURL(/\/en\/pro$/);

  await page.goto("/en/p/avi-barbershop");
  await expect(page.getByText("This is your page")).toBeVisible();
  await expect(page.getByRole("link", { name: "Book", exact: true })).toHaveCount(0);

  await page.goto("/en/p/dr-maya-levi");
  await page.getByRole("link", { name: "Book", exact: true }).first().click();
  await page.locator("[aria-pressed]:not([disabled])").first().click();
  await page.getByRole("button", { name: /^\d\d:\d\d$/ }).first().click();
  await page.getByRole("button", { name: "Confirm booking" }).click();

  await expect(page).toHaveURL(/\/en\/account\/bookings\?booked=/);
  await expect(page.getByText(/Initial assessment · Dr\. Maya Levi/)).toBeVisible();
  // Same login, two sides: the header switches between them.
  const client = page.getByRole("banner").getByRole("link", { name: "My bookings", exact: true });
  const professional = page.getByRole("banner").getByRole("link", { name: "Client bookings", exact: true });
  await expect(client).toHaveAttribute("aria-current", "page");
  await professional.click();
  await expect(page).toHaveURL(/\/en\/pro$/);
  await expect(professional).toHaveAttribute("aria-current", "page");
});

test("a client becomes a professional on the same account", async ({ page }) => {
  const email = `switch-${Date.now()}@e2e.test`;
  await register(page, { name: "Lior Peretz", email }, "client");
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole("banner").getByRole("link", { name: "My bookings" })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Client bookings", exact: true })).toHaveCount(0);

  await page.goto("/en/account/bookings");
  await page.getByRole("main").getByRole("link", { name: "Become a professional" }).click();
  await expect(page).toHaveURL(/\/en\/pro\/onboarding$/);
  await page.getByLabel("Business or display name", { exact: true }).fill("Lior Fitness");
  await page.locator('select[name="categoryId"]').selectOption({ label: "Personal trainer" });
  await page.getByRole("button", { name: "Create my profile" }).click();

  await expect(page).toHaveURL(/\/en\/pro\/services$/);
  await page.getByRole("banner").getByRole("link", { name: "My bookings", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/account\/bookings$/);
  // Now a professional: the "become a professional" prompt is gone.
  await expect(page.getByRole("main").getByRole("link", { name: "Become a professional" })).toHaveCount(0);
});

test("a professional closes their profile, then deletes their account", async ({ page }) => {
  // Seeded lawyer (prisma/seed.ts); no other test uses this account.
  await page.goto("/en/login");
  await page.getByLabel("Email", { exact: true }).fill("noa@demo.test");
  await page.getByLabel("Password", { exact: true }).fill("demo1234");
  await page.getByRole("button", { name: "Log in" }).last().click();
  await expect(page).toHaveURL(/\/en\/pro$/);

  // Close only the professional side.
  await page.goto("/en/pro/settings");
  const confirmPassword = page.getByLabel("Enter your password to confirm", { exact: true });
  await confirmPassword.fill("not-my-password");
  await page.getByLabel("I understand this can't be undone").check();
  await page.getByRole("button", { name: "Close my professional profile" }).click();
  await expect(page.getByText("Wrong password.")).toBeVisible();

  await confirmPassword.fill("demo1234");
  await page.getByLabel("I understand this can't be undone").check();
  await page.getByRole("button", { name: "Close my professional profile" }).click();
  await expect(page).toHaveURL(/\/en\/account\/bookings\?profileClosed=1/);
  await expect(page.getByText("Your professional profile was closed.")).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Client bookings", exact: true })).toHaveCount(0);
  await page.goto("/en/p/noa-ben-david-law");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();

  // Reopen it through "Become a professional": same account, profile back as a draft.
  await page.goto("/en/account/bookings");
  await page.getByRole("main").getByRole("link", { name: "Become a professional" }).click();
  await page.getByLabel("Business or display name", { exact: true }).fill("Adv. Noa Ben-David");
  await page.getByLabel("Page address", { exact: true }).fill("noa-ben-david-law");
  await page.locator('select[name="categoryId"]').selectOption({ label: "Lawyer" });
  await page.getByRole("button", { name: "Create my profile" }).click();
  await expect(page).toHaveURL(/\/en\/pro$/);
  await expect(page.getByText("Your page is not published yet")).toBeVisible();

  // Then delete the whole account (which closes the reopened profile too).
  await page.goto("/en/account/settings");
  await expect(page.getByText("Your professional profile is closed too")).toBeVisible();
  await page.getByLabel("Enter your password to confirm", { exact: true }).fill("demo1234");
  await page.getByLabel("I understand this can't be undone").check();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/en\?accountDeleted=1/);
  await expect(page.getByText("Your account was deleted.")).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Log in" })).toBeVisible();

  await page.goto("/en/login");
  await page.getByLabel("Email", { exact: true }).fill("noa@demo.test");
  await page.getByLabel("Password", { exact: true }).fill("demo1234");
  await page.getByRole("button", { name: "Log in" }).last().click();
  await expect(page.getByText("Wrong email or password.")).toBeVisible();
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
