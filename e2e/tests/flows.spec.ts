import { expect, test, type Page } from "@playwright/test";

const BASE = process.env.E2E_BASE_URL || "http://localhost:8080";
const PASSWORD = "password123";
const HOLDER = "Playwright Intern";

const ADMIN = "certadmin@demo.com";
const REVIEWER = "certreviewer@demo.com";
const INTERN = "certdemo@demo.com";

async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/login/);
}

// the tests build on each other: the review in test 4 makes the certificate of tests 5 to 7
test.describe.configure({ mode: "serial" });

let verifyPath = "";

test("a wrong password is refused and the person stays on the login page", async ({
  page,
}) => {
  await login(page, ADMIN, "not-the-password");

  await expect(page.locator(".error")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("an admin sees the admin pages", async ({ page }) => {
  await login(page, ADMIN);

  await expect(page.getByRole("link", { name: "Interns" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cohorts" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tasks" })).toBeVisible();

  await page.getByRole("link", { name: "Interns" }).click();
  await expect(page.getByRole("heading", { name: "Interns" })).toBeVisible();
  await expect(page.getByText(HOLDER)).toBeVisible();

  await logout(page);
});

test("an intern has no admin links and sees the progress towards the certificate", async ({
  page,
}) => {
  await login(page, INTERN);

  await expect(page.getByRole("link", { name: "My tasks" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Timeline" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Interns" })).toHaveCount(0);

  await expect(
    page.getByRole("heading", { name: "Your certificate" }),
  ).toBeVisible();
  await expect(page.getByText("7 / 8 approved")).toBeVisible();

  await logout(page);
});

test("a reviewer reviews the last task and it leaves the queue", async ({
  page,
}) => {
  await login(page, REVIEWER);

  await page.getByRole("link", { name: "Reviews" }).click();
  await expect(
    page.getByRole("heading", { name: "Pending reviews" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Review", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Week 8: Make it shippable" }),
  ).toBeVisible();

  // a review without scores is refused by the form
  await page.getByRole("button", { name: "Submit review" }).click();
  await expect(page.getByText("Please give a score for")).toBeVisible();

  for (const item of [
    "Correctness",
    "Code quality",
    "Completeness",
    "Communication",
  ]) {
    await page
      .getByRole("radiogroup", { name: item })
      .getByRole("radio", { name: "4", exact: true })
      .click();
  }
  await page
    .getByLabel("Written feedback")
    .fill("Everything works and the tests are green.");
  await page.getByRole("button", { name: "Submit review" }).click();

  await expect(page).toHaveURL(/\/review$/);
  await expect(
    page.getByText("Nothing is waiting for a review."),
  ).toBeVisible();

  await logout(page);
});

test("the intern now has the certificate and can download the PDF", async ({
  page,
}) => {
  await login(page, INTERN);

  await expect(
    page.getByRole("heading", { name: "Your certificate is ready" }),
  ).toBeVisible();
  await expect(page.getByText("8 / 8 approved")).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("zalvantic-certificate.pdf");

  verifyPath =
    (await page
      .getByRole("link", { name: "Open verify page" })
      .getAttribute("href")) ?? "";
  expect(verifyPath).toMatch(/^\/verify\/[A-Za-z0-9_-]{32}$/);

  await logout(page);
});

test("anybody can check the certificate without logging in, and a wrong code is not found", async ({
  browser,
}) => {
  // a new browser with nobody logged in
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();

  await page.goto(verifyPath);
  await expect(page.getByText("Verified certificate")).toBeVisible();
  await expect(page.getByRole("heading", { name: HOLDER })).toBeVisible();
  // the public page has no menu
  await expect(page.getByRole("link", { name: "Dashboard" })).toHaveCount(0);

  const last = verifyPath.slice(-1);
  await page.goto(verifyPath.slice(0, -1) + (last === "A" ? "B" : "A"));
  await expect(
    page.getByRole("heading", { name: "Certificate not found" }),
  ).toBeVisible();

  await context.close();
});

test("the admin finds the review and the certificate in the audit log", async ({
  page,
}) => {
  await login(page, ADMIN);

  await page.getByRole("link", { name: /audit/i }).click();
  await expect(page.locator("table").getByText("review.created").first()).toBeVisible();
  await expect(page.locator("table").getByText("certificate.issued").first()).toBeVisible();

  await logout(page);
});
