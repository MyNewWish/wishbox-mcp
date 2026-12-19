// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import type { Env } from "../env";

/** The sign-in providers wishbox knows. */
export const SIGN_IN_PROVIDERS = ["github", "google"] as const;
/** A sign-in provider. */
export type SignInProvider = (typeof SIGN_IN_PROVIDERS)[number];

/** A comma-separated list of emails, trimmed and lower case. */
export function parseEmailList(text: string | undefined): string[] {
  return (text ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

/** Whether this email may use wishbox. Read from the variable on every call, so a change applies at once. */
export function isEmailAllowed(env: Env, email: string): boolean {
  return parseEmailList(env.ALLOWED_EMAILS).includes(email.trim().toLowerCase());
}

/** Sign-in providers whose client id and secret are both set. */
export function listSignInProviders(env: Env): SignInProvider[] {
  const providers: SignInProvider[] = [];
  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) providers.push("github");
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) providers.push("google");
  return providers;
}
