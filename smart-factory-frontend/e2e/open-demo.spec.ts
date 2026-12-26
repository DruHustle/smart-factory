import { expect, test, type Page } from "@playwright/test";

const isApi = (url: string) =>
  /^\/(api|trpc|health)(\/|$)/.test(new URL(url).pathname);

/** Records every request the page makes outside its own public files. */
function watchRequests(page: Page) {
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (/^(blob|data):/.test(url)) return;
    if (
      isApi(url) ||
      request.method() !== "GET" ||
      new URL(url).hostname !== "factory.localhost"
    )
      outside.push(`${request.method()} ${url}`);
  });
  return outside;
}

const openDemo = async (page: Page, screen = "") => {
  await page.goto(`/demo${screen && `#${screen}`}`);
  await expect(page.getByText("Demo with sample data")).toBeVisible();
};
const machine = (page: Page, name: string) =>
  page
    .getByRole("region", { name: "Machines now" })
    .getByRole("link", { name: new RegExp(name) });
const navigate = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true }).first().click();

test("a visitor opens the demo from the first page and explores it", async ({
  page,
  context,
}) => {
  const outside = watchRequests(page);
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));

  await page.goto("/");
  await page.getByRole("link", { name: "Explore the demo" }).click();
  await expect(page).toHaveURL("/demo");
  await expect(page.getByText("Demo with sample data")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();

  const now = page.getByRole("region", { name: "Machines now" });
  await expect(now.getByRole("link")).toHaveCount(8);
  await expect(now).toContainText("Sample values");
  await expect(machine(page, "C-04")).toContainText("Needs attention");
  await expect(machine(page, "M-02")).toContainText("Standing");
  await expect(machine(page, "R-07")).toContainText("In maintenance");

  // The values move on their own.
  const before = await now.innerText();
  await expect.poll(() => now.innerText(), { timeout: 20000 }).not.toBe(before);

  await navigate(page, "Assets & devices");
  await expect(
    page.getByRole("heading", { name: "Assets & devices", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("17 items", { exact: true })).toBeVisible();
  await navigate(page, "Monitoring");
  await expect(page.getByText(/^9 sources/)).toBeVisible();
  await navigate(page, "Analytics");
  await expect(
    page.getByRole("heading", { name: "Analytics", exact: true }),
  ).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL("/demo#/analytics");
  await expect(page.getByText("Demo with sample data")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Analytics", exact: true }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Back to first page" }).click();
  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("link", { name: "Explore the demo" }),
  ).toBeVisible();

  expect(outside).toEqual([]);
  expect(failures).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
});

test("Pause holds every value still until the visitor resumes", async ({
  page,
}) => {
  await openDemo(page, "/monitoring");
  const sources = page.getByRole("article").first();
  const values = () =>
    page
      .getByRole("article")
      .evaluateAll((list) =>
        list.map((source) =>
          (source as HTMLElement).innerText.match(/[\d.,]+/g),
        ),
      );
  await expect(sources).toContainText("rpm");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(page.getByText(/Updates paused/)).toBeVisible();
  const paused = await values();
  await page.waitForTimeout(11000);
  expect(await values()).toEqual(paused);
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await expect.poll(values, { timeout: 20000 }).not.toEqual(paused);
});

test("a completed follow-up leaves the overview at once", async ({ page }) => {
  await openDemo(page);
  const followUp = page.getByRole("link", {
    name: /Finish the gripper service/,
  });
  await followUp.click();
  const title = "Finish the gripper service on palletiser R-07",
    action = page
      .getByRole("region", { name: "Incident actions" })
      .getByRole("listitem");
  await action.getByText(title).click();
  await action.getByLabel(`Status for ${title}`).selectOption("completed");
  await action.getByLabel(`Outcome for ${title}`).fill("The gripper works.");
  await action.getByRole("button", { name: "Save action" }).click();
  await expect(action).toContainText("Completed");
  await navigate(page, "Overview");
  await expect(
    page.getByRole("link", { name: /Replace the shaft seal/ }),
  ).toBeVisible();
  await expect(followUp).toHaveCount(0);
});

test("an acknowledged alert changes in this tab and returns after a reload", async ({
  page,
}) => {
  const outside = watchRequests(page);
  await openDemo(page);
  await machine(page, "C-04").click();
  await expect(
    page.getByRole("heading", { name: /Vibration on packaging conveyor C-04/ }),
  ).toBeVisible();
  await expect(page.getByText("Review: Active")).toBeVisible();
  await page.getByRole("button", { name: "Acknowledge", exact: true }).click();
  await expect(page.getByText("Review: Acknowledged")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Acknowledge", exact: true }),
  ).toHaveCount(0);

  // The notification about it is read, and an empty view explains itself.
  await page.goto("/demo#/notifications?view=unread");
  await expect(page.getByText("No matching updates")).toBeVisible();
  await expect(page.getByText(/private/)).toHaveCount(0);
  await page.goBack();
  await expect(page.getByText("Review: Acknowledged")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Review: Active")).toBeVisible();
  expect(outside).toEqual([]);
});

test("the maintenance history and the sample passport are open to everyone", async ({
  page,
}) => {
  const outside = watchRequests(page);
  await page.goto("/");
  await page
    .getByRole("link", { name: "Open maintenance history in the demo" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Packaging conveyor C-04" }),
  ).toBeVisible();
  await expect(page.getByText(/Drive bearing greased/)).toBeVisible();
  await expect(
    page.getByRole("tab", { name: /Connect|Firmware|Diagnostics/ }),
  ).toHaveCount(0);

  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Print EUDPP" }).click();
  await expect(
    (await opened).getByText("Demo product passport · simulated information"),
  ).toBeVisible();
  expect(outside).toEqual([]);
});

test("a step for the visitor's own factory explains itself and leads to sign-in", async ({
  page,
}) => {
  await openDemo(page, "/inventory");
  await page.getByRole("button", { name: "Add item" }).click();
  const dialog = page.getByRole("dialog", { name: "This needs an account" });
  await expect(dialog).toContainText(
    "Adding equipment needs an account with your own factory.",
  );
  await dialog.getByRole("button", { name: "Keep exploring" }).click();
  await expect(dialog).toHaveCount(0);

  await page.goto("/demo#/administration");
  await expect(
    page.getByRole("heading", { name: "This page needs an account" }),
  ).toBeVisible();

  await page
    .getByRole("region", { name: "Demo", exact: true })
    .getByRole("link", { name: "Sign in" })
    .click();
  await expect(page).toHaveURL("/#/login");
  await expect(page.getByText("Demo with sample data")).toHaveCount(0);
});

test("the demo leaves a signed-in browser as it was", async ({
  page,
  context,
  baseURL,
}) => {
  const cookies = ["app_session_id", "smart_factory_data_workspace"].map(
    (name) => ({ name, value: "unchanged", url: baseURL! }),
  );
  await context.addCookies(cookies);
  const outside = watchRequests(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem("workspace-choice"))
      localStorage.setItem("workspace-choice", "kept");
  });
  await openDemo(page, "/alerts");
  await expect(
    page.getByRole("heading", { name: "Alerts", exact: true }),
  ).toBeVisible();
  // The page cannot read the session, the saved choices or the API.
  expect(
    await page.evaluate(async () => ({
      cookie: document.cookie,
      stored: localStorage.getItem("workspace-choice"),
      api: await fetch("/api/trpc/auth.me").then(
        () => "answered",
        () => "refused",
      ),
    })),
  ).toEqual({ cookie: "", stored: null, api: "refused" });
  expect(outside).toEqual([]);
  expect(
    (await context.cookies()).map(({ name, value }) => ({ name, value })),
  ).toEqual(cookies.map(({ name, value }) => ({ name, value })));

  await page.goto("/");
  expect(
    await page.evaluate(() => localStorage.getItem("workspace-choice")),
  ).toBe("kept");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("every demo screen fits the width", async ({ page }) => {
    const outside = watchRequests(page);
    const sideways = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: "Explore the demo" }),
    ).toBeInViewport();
    await expect(
      page.getByRole("link", { name: "Sign in", exact: true }),
    ).toBeInViewport();
    expect(await sideways()).toBeLessThanOrEqual(0);

    for (const [screen, heading] of [
      ["/", "Overview"],
      ["/inventory", "Assets & devices"],
      ["/inventory/asset:104/activity", "Packaging conveyor C-04"],
      ["/monitoring", "Monitoring"],
      ["/alerts", "Alerts"],
      ["/alerts/1042", /Vibration on packaging conveyor/],
      ["/analytics", "Analytics"],
      ["/notifications", "Notifications"],
    ] as const) {
      await page.goto("/demo#" + screen);
      await expect(
        page.getByRole("heading", { name: heading }).first(),
      ).toBeVisible();
      await expect(page.getByText("Demo with sample data")).toBeInViewport();
      await expect(
        page
          .getByRole("region", { name: "Demo", exact: true })
          .getByRole("link", { name: "Sign in" }),
      ).toBeInViewport();
      expect(await sideways(), screen).toBeLessThanOrEqual(0);
    }
    expect(outside).toEqual([]);
  });
});
