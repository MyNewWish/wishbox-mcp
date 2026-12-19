// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * The faked outbound fetch for the Worker seam: answers by "METHOD https://host/path". Install it with
 * `vi.stubGlobal("fetch", network.fetch)`.
 */

/** Answers one route; may read the request. */
export type FakeHandler = (request: Request) => Response | Promise<Response>;

/** A fake network with a route table. */
export interface FakeNetwork {
  fetch: typeof fetch;
  /** Adds or replaces the answer for "METHOD https://host/path" (query ignored). */
  on(route: string, handler: FakeHandler): void;
}

/** Creates a fake network; an unknown route throws, so tests see every call the Worker makes. */
export function createFakeNetwork(): FakeNetwork {
  const table = new Map<string, FakeHandler>();
  const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const route = `${request.method} ${url.origin}${url.pathname}`;
    const handler = table.get(route);
    if (!handler) throw new Error(`Unexpected request: ${route}`);
    return handler(request);
  }) as typeof fetch;
  return { fetch: fakeFetch, on: (route, handler) => void table.set(route, handler) };
}
