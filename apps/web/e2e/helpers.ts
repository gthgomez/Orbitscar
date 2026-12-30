import { expect, type Page } from "@playwright/test";
import { cameraCenter } from "../src/state/game-session.js";

export const ARENA = { width: 1200, height: 800 };

export async function freshColony(page: Page): Promise<void> {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Home colony");
}

export async function boot(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
}

/** The app re-renders its DOM after every action, so every click resolves a fresh locator. */
export async function act(page: Page, action: string): Promise<void> {
  const button = page.locator(`[data-action="${action}"]`).last();
  await button.waitFor({ state: "attached" });
  if (!(await button.isVisible())) {
    const summary = page.locator("details.colony-operations > summary");
    if (await summary.isVisible()) await summary.click();
  }
  await expect(button).toBeVisible();
  await expect(button).toBeEnabled();
  try {
    await button.click({ timeout: 8000 });
  } catch {
    // During live battles the panel DOM is replaced periodically, which can keep
    // Playwright's stability wait from ever passing. Fall back to a real mouse
    // click at the button's current center (what a player would do), retrying
    // while the node is mid-replacement.
    let clicked = false;
    for (let attempt = 0; attempt < 24 && !clicked; attempt++) {
      const current = page.locator(`[data-action="${action}"]`).last();
      const box = await current.boundingBox().catch(() => null);
      if (!box) { await page.waitForTimeout(250); continue; }
      await page.evaluate((act) => { const el = [...document.querySelectorAll(`[data-action="${act}"]`)].at(-1); el?.scrollIntoView({ block: "center" }); }, action);
      await page.waitForTimeout(120);
      const fresh = await current.boundingBox().catch(() => null);
      if (!fresh) continue;
      await page.mouse.click(fresh.x + fresh.width / 2, fresh.y + fresh.height / 2);
      clicked = true;
    }
    if (!clicked) throw new Error(`could not click ${action} after retries`);
  }
  await expect(page.locator(".shell")).toHaveAttribute("data-authority-busy", "false");
}

/** Navigate via the top bar; nav actions collide with same-action content buttons. */
export async function navTo(page: Page, mode: "colony" | "targets" | "army"): Promise<void> {
  const button = page.locator(`.nav [data-action="${mode}"]`);
  await button.waitFor({ state: "attached" });
  await button.click();
  await expect(page.locator(".shell")).toHaveAttribute("data-authority-busy", "false");
}

/** Canvas mapping: camera centers on cameraCenter() (offset away from the DOM panel) and zooms to fit; match scene.ts behavior. */
export function worldToScreen(viewport: { width: number; height: number }, world: { x: number; y: number }): { x: number; y: number } {
  const zoom = Math.max(0.55, Math.min(1.5, Math.min(viewport.width / ARENA.width, viewport.height / ARENA.height)));
  const center = cameraCenter(viewport.width);
  return {
    x: (world.x - center.x) * zoom + viewport.width / 2,
    y: (world.y - center.y) * zoom + viewport.height / 2,
  };
}

export async function tapWorld(page: Page, world: { x: number; y: number }): Promise<void> {
  const canvas = page.locator("canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("canvas missing");
  const screen = worldToScreen(page.viewportSize() ?? { width: 1280, height: 720 }, world);
  await page.mouse.click(box.x + screen.x, box.y + screen.y);
}

export async function notice(page: Page): Promise<string> {
  return (await page.locator("[role=status]").first().textContent()) ?? "";
}

export async function statusText(page: Page): Promise<string> {
  return (await page.locator("[role=status]").last().textContent()) ?? "";
}

export async function metrics(page: Page): Promise<string> {
  return (await page.locator(".metrics").textContent()) ?? "";
}

/** Stage a wave from the current draft on the given approach. The deployment screen now preselects a suggested zone, so always choose explicitly. */
export async function deployWave(page: Page, zone: "west" | "north" | "south" | "east", holdBack: number): Promise<void> {
  await act(page, `zone:${zone}`);
  for (let i = 0; i < holdBack; i++) await act(page, "wave:-:line_rigger");
  await act(page, "deploy-wave");
}

export async function waitForBattleEnd(page: Page): Promise<void> {
  const reportButton = page.locator('[data-action="report"]');
  await expect.poll(async () => (await reportButton.getAttribute("disabled")) === null, { timeout: 120_000, intervals: [1_000, 2_000, 5_000] }).toBe(true);
}

export async function pageErrors(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  return errors;
}
