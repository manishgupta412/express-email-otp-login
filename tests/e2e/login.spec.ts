import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { codeFrom, KNOWN, linkFrom, type SentEmail } from "../helpers.js";

async function lastEmail(request: APIRequestContext): Promise<SentEmail> {
  const response = await request.get("/test/last-email");
  expect(response.ok()).toBe(true);
  return (await response.json()) as SentEmail;
}

async function requestLogin(page: Page, method: "code" | "link", javaScriptEnabled: boolean): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(KNOWN);
  const choice = method === "code" ? "A 6-digit code" : "A magic link";
  await page.getByText(choice, { exact: true }).click();
  await expect(page.getByRole("radio", { name: new RegExp(choice) })).toBeChecked();
  const label = javaScriptEnabled ? (method === "code" ? "Send code" : "Send link") : "Continue";
  await page.getByRole("button", { name: label }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
}

async function enterCode(page: Page, code: string): Promise<void> {
  const boxes = page.getByRole("textbox", { name: /^Digit \d of 6$/ });
  if (await boxes.count()) {
    for (const [i, digit] of [...code].entries()) {
      await boxes.nth(i).fill(digit);
    }
    return;
  }
  const input = page.getByRole("textbox", { name: "6-digit code" });
  await input.fill(code);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function expectDashboard(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "You're signed in" })).toBeVisible();
  await expect(page.locator("main")).toContainText(`Signed in as ${KNOWN}.`);
}

test.beforeEach(async ({ request }) => {
  const response = await request.post("/test/reset");
  expect(response.ok()).toBe(true);
});

for (const javaScriptEnabled of [true, false]) {
  test.describe(`login with JavaScript ${javaScriptEnabled ? "enabled" : "disabled"}`, () => {
    test.use({ javaScriptEnabled });

    test("code flow reaches the dashboard", async ({ page, request }) => {
      await requestLogin(page, "code", javaScriptEnabled);
      const mail = await lastEmail(request);
      expect(mail.method).toBe("code");
      await enterCode(page, codeFrom(mail));
      await expectDashboard(page);
    });

    test("magic link flow reaches the dashboard", async ({ page, request }) => {
      await requestLogin(page, "link", javaScriptEnabled);
      const mail = await lastEmail(request);
      expect(mail.method).toBe("link");
      const { path } = linkFrom(mail);
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Finish signing in" })).toBeVisible();
      await page.getByRole("button", { name: "Continue signing in" }).click();
      await expectDashboard(page);
    });
  });
}
