import { expect, type Locator } from "@playwright/test";

/** A validated preview and a persisted project ID both predate completion.
 * Wait for the workspace restore, resource commit and final layout switch. */
export async function expectProjectOpened(panel: Locator) {
  await expect(panel.getByTestId("project-message")).toContainText(
    "Opened supported project workspace", { timeout: 60_000 });
}
