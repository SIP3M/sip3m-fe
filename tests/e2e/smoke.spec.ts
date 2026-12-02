import { expect, test } from "@playwright/test";

test("homepage renders without contacting external services", async ({
  page,
}, testInfo) => {
  const baseURL = testInfo.project.use.baseURL;
  if (typeof baseURL !== "string") {
    throw new Error("Playwright baseURL must be configured for this test.");
  }

  const appOrigin = new URL(baseURL).origin;
  await page.route("**/*", (route) => {
    const requestOrigin = new URL(route.request().url()).origin;
    return requestOrigin === appOrigin ? route.continue() : route.abort();
  });

  await page.goto("/");

  await expect(page).toHaveTitle("Sistem Informasi LPPM");
  await expect(
    page.getByRole("heading", { name: "SISTEM INFORMASI LPPM" }),
  ).toBeVisible();
});
