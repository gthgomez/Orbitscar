import { expect, test, type Page } from "@playwright/test";
import { act, freshColony } from "./helpers.js";
import { storageKey } from "../src/persistence/colony-save.js";

const meridianKey = "orbitscar.meridian.v1";
const action = (page: Page, name: string) =>
  page.locator(`[data-a="${name}"]`).first();
const read = (page: Page, key: string) =>
  page.evaluate((k) => localStorage.getItem(k), key);
async function colony(page: Page) {
  const value = await read(page, meridianKey);
  expect(value).toBeTruthy();
  return JSON.parse(value!);
}

async function accelerate(page: Page) {
  const speed = action(page, "speed");
  await expect(speed).toHaveText("1×");
  await speed.click();
  await speed.click();
  await expect(speed).toHaveText("4×");
}

test("Meridian opens from classic, recovers a sortie, inspects a blast and settles only once", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await freshColony(page);
  await act(page, "save");
  const original = await read(page, storageKey);
  expect(original).toBeTruthy();
  await page.getByRole("link", { name: "Play Meridian 3.0" }).click();
  await expect(page).toHaveURL(/\/meridian\/$/);
  const click = (name: string) => action(page, name).click();
  await click("sectors");
  await click("map:0");
  await expect(action(page, "go")).toBeDisabled();
  await click("north");
  await click("go");
  await click("pause");
  expect((await colony(page)).active).toBeTruthy();
  await page.reload();
  await accelerate(page);
  const report = page.locator("#dialog");
  await expect(report).toContainText("Relay captured", { timeout: 90000 });
  await expect(report).toContainText("1 attacker loss");
  await expect(report).toContainText("34.8 s");
  const paid = await colony(page);
  expect(paid.won).toEqual([0]);
  expect(paid.active).toBeNull();
  expect(paid.army[0]).toBe(5);
  await click("analyze");
  await expect(page.locator("#alert")).toContainText("units struck");
  await expect(action(page, "step")).toBeVisible();
  await click("step");
  await click("pause");
  await accelerate(page);
  await expect(action(page, "replay")).toBeVisible({ timeout: 75000 });
  const after = await colony(page);
  for (const key of ["won", "seq", "army", "last", "active", "buildings"])
    expect(after[key]).toEqual(paid[key]);
  // Three level-one wells continue earning during replay. Exclude that income.
  const delta = after.cash.map(
    (value: number, i: number) => value - paid.cash[i],
  );
  const periods = delta[0] / 13;
  expect(Number.isInteger(periods)).toBe(true);
  expect(delta).toEqual([13 * periods, 5 * periods, 2 * periods]);
  await click("home");
  await page.reload();
  await click("sectors");
  await expect(action(page, "map:1")).toBeEnabled();
  await expect(action(page, "map:2")).toBeDisabled();
  await click("close");
  expect(await read(page, storageKey)).toBe(original);
  await page.getByRole("link", { name: "Return to classic colony" }).click();
  await expect(page.locator("h1")).toHaveText("Home colony");
  expect((await colony(page)).won).toEqual([0]);
  expect(errors).toEqual([]);
});

test.describe("Meridian on a touch viewport", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  test("fits a Rapid battery through Mark V and defends after reload", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const tap = (name: string) => action(page, name).tap();
    await page.goto("/meridian/");
    await tap("armory");
    await tap("branch:B");
    for (const level of ["II", "III", "IV", "V"]) {
      await expect(action(page, "fit")).toHaveText("Fit Mark " + level);
      await tap("fit");
      if (level !== "V") await tap("upgrade");
    }
    await page.reload();
    await tap("armory");
    if (!(await page.locator(".where").innerText()).includes("400, 400"))
      await tap("previous");
    await expect(page.locator(".equipped")).toContainText("Crown rail");
    await expect(page.locator(".choices")).toContainText("Rapid");
    await tap("close");
    await tap("raid");
    await accelerate(page);
    await expect(page.locator("#dialog")).toContainText("Base held", {
      timeout: 90000,
    });
    expect((await colony(page)).active).toBeNull();
    expect(errors).toEqual([]);
  });
});
