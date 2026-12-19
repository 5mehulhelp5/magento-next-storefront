import type { Page } from "@playwright/test";

/** The toasts in the shop frame's region (#546), oldest first. */
export const toasts = (page: Page) =>
  page.locator('[data-slot="toast-region"] [data-slot="toast"]');
