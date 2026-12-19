// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import type { Env } from "../env";

/** Hono's types for this Worker: the bindings. */
export interface AppEnv {
  Bindings: Env;
}
