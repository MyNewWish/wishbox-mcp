// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "./app-env";
import { renderPage } from "./pages";

/**
 * Refuses a form post whose Origin isn't this Worker, so another site can't answer the consent form
 * for someone. Browsers send Origin on every form post; a post without one is refused too.
 */
export function requireSameOrigin(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (c.req.header("origin") !== new URL(c.req.url).origin) return renderPage("Refused", "<p>This form must be sent from wishbox's own page.</p>", 403);
    await next();
  };
}
