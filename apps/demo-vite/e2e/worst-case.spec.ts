import { expect, test } from "@playwright/test";

import {
  CJK_WALLET,
  LONG_ERROR_WALLET,
  LONG_NAME_WALLET,
  MANY_ACCOUNTS_WALLET,
  RTL_WALLET,
  installWorstCaseWallets,
} from "../../../tests/worst-case-wallets";

for (const width of [320, 390, 1280]) {
  test(`survives worst-case wallets at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ height: 800, width });
    await installWorstCaseWallets(page);
    await page.goto("/");

    const fitsViewport = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

    await expect(page.getByRole("button", { name: `${CJK_WALLET} (evm)` })).toBeVisible();
    await expect(page.getByRole("button", { name: `${RTL_WALLET} (evm)` })).toBeVisible();
    const lastPlatform = page.getByRole("button", { name: "Ledger (bitcoin)" });
    await lastPlatform.scrollIntoViewIfNeeded();
    await expect(lastPlatform).toBeInViewport({ ratio: 1 });
    expect(await fitsViewport()).toBe(true);

    await page.getByRole("button", { name: `${LONG_ERROR_WALLET} (evm)` }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    expect(await fitsViewport()).toBe(true);

    await page.getByRole("button", { name: `${LONG_NAME_WALLET} (evm)` }).click();
    await page.getByRole("button", { name: `${MANY_ACCOUNTS_WALLET} (evm)` }).click();
    await expect(page.getByRole("button", { name: "Disconnect" })).toHaveCount(2);
    const makeActive = page.getByRole("button", { name: "Make active" });
    await makeActive.scrollIntoViewIfNeeded();
    await expect(makeActive).toBeInViewport({ ratio: 1 });
    expect(await fitsViewport()).toBe(true);
  });
}
