// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { readSessionEmail, SESSION_COOKIE } from "../auth/page-session";
import type { AppEnv } from "./app-env";
import { renderPage } from "./pages";

/** The signed-in pages' types: the bindings, and the signed-in email every route can read. */
export interface SignedInEnv extends AppEnv {
  Variables: { email: string };
}

/**
 * Hono middleware for the signed-in pages: the session is checked again on every request, so an email taken off the
 * list is signed out on its next visit, and every answer is no-store so Back after signing out shows nothing.
 */
export function requirePageSession(): MiddlewareHandler<SignedInEnv> {
  return async (c, next) => {
    const email = await readSessionEmail(c.env, getCookie(c, SESSION_COOKIE));
    if (email) {
      c.set("email", email);
      await next();
    } else {
      // Signed out: a GET goes to the root page to sign in; a form post is refused.
      c.res = c.req.method === "GET" ? c.redirect("/", 302) : renderPage("Signed out", '<p>Sign in on <a href="/">the wishbox page</a> first.</p>', 403);
    }
    c.res.headers.set("Cache-Control", "no-store");
  };
}
