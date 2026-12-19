// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// The Worker as a whole: headers, and migrations applied on the first request or cron run.
import { describe, expect, it, vi } from "vitest";
import { createFakeContext, createFakeEnv, type FakeD1 } from "./testing/fake-env";

/** A fresh copy of the Worker module, as a new isolate would load it after a deploy. */
async function loadWorker() {
  vi.resetModules();
  return (await import("./index")).default;
}

function buildRequest(path: string): Request {
  return new Request(`https://wishbox.example.workers.dev${path}`);
}

/** Whether wrangler's migration ledger exists, which the Worker creates when it migrates. */
function hasMigrated(db: FakeD1): boolean {
  return db.rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'd1_migrations'").length === 1;
}

describe("the Worker", () => {
  it("answers an unknown path with 404 and the security headers", async () => {
    const worker = await loadWorker();
    const response = await worker.fetch(buildRequest("/nothing-here"), createFakeEnv(), createFakeContext());

    expect(response.status).toBe(404);
    expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(response.headers.get("strict-transport-security")).toBe("max-age=31536000; includeSubDomains");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("migrates the database on the first request", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();

    const response = await worker.fetch(buildRequest("/"), env, createFakeContext());

    expect(response.status).toBe(200);
    expect(hasMigrated(env.DB)).toBe(true);
  });

  it("does not touch the schema again on later requests", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();
    await worker.fetch(buildRequest("/"), env, createFakeContext());
    env.DB.failNext = /d1_migrations/;

    const response = await worker.fetch(buildRequest("/"), env, createFakeContext());

    expect(response.status).toBe(200);
    expect(env.DB.failNext).not.toBeNull();
  });

  it("answers 500 while the database is unreachable and migrates on the next request", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();
    env.DB.failNext = /d1_migrations/;
    vi.spyOn(console, "error").mockImplementationOnce(() => {});

    const failed = await worker.fetch(buildRequest("/"), env, createFakeContext());
    const next = await worker.fetch(buildRequest("/"), env, createFakeContext());

    expect(failed.status).toBe(500);
    expect(await failed.text()).toContain("The database isn't ready");
    expect(next.status).toBe(200);
  });

  it("migrates from the daily job too", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();
    const cron = { cron: "0 3 * * *", scheduledTime: 0, noRetry: () => {} } as unknown as ScheduledController;

    await worker.scheduled(cron, env);

    expect(hasMigrated(env.DB)).toBe(true);
  });
});
