import type { BrowserContext } from "@playwright/test";
import { BASE_URL } from "./env";

/**
 * AdamRMS serves everything its pages need itself (see src/static-assets/npm), so that it works on a
 * network with no internet connection. The browser tests run the same way: a request to any other site
 * fails, as it would there, so a page that came to depend on one would break here first.
 *
 * The few things that are meant to come from elsewhere (the YouTube player in training modules, an
 * administrator's analytics snippet) are blocked too, so what a page does never depends on a service the
 * tests don't control.
 */
export async function blockOtherSites(context: BrowserContext) {
  await context.route(/^https?:\/\//, (route) => (route.request().url().startsWith(BASE_URL) ? route.fallback() : route.abort("internetdisconnected")));
}
