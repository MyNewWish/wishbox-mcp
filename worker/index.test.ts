// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// The Worker as a whole: headers, and migrations applied on the first request or cron run.
import { describe, expect, it, vi } from "vitest";
import { createFakeContext, createFakeEnv, type FakeEnv } from "./testing/fake-env";

/** A fresh copy of the Worker module, as a new isolate would load it after a deploy. */
async function loadWorker() {
  vi.resetModules();
  return (await import("./index")).default;
}

function buildRequest(path: string): Request {
  return new Request(`https://wishbox.example.workers.dev${path}`);
}

/** Runs the daily job as Cloudflare's cron does; what it logged. */
async function runDailyJob(worker: Awaited<ReturnType<typeof loadWorker>>, env: FakeEnv): Promise<string[]> {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const cron = { cron: "0 3 * * *", scheduledTime: 0, noRetry: () => {} } as unknown as ScheduledController;
  await worker.scheduled(cron, env);
  const lines = log.mock.calls.map((args) => args.join(" "));
  log.mockRestore();
  return lines;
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

  it("keeps serving the page once migrated, even while the database is down", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();
    await worker.fetch(buildRequest("/"), env, createFakeContext());
    env.DB.isDown = true;

    const response = await worker.fetch(buildRequest("/"), env, createFakeContext());

    expect(response.status).toBe(200);
  });

  it("answers 500 while the database is down and migrates on the next request", async () => {
    const worker = await loadWorker();
    const env = createFakeEnv();
    env.DB.isDown = true;
    vi.spyOn(console, "error").mockImplementationOnce(() => {});

    const failed = await worker.fetch(buildRequest("/"), env, createFakeContext());
    env.DB.isDown = false;
    const next = await worker.fetch(buildRequest("/"), env, createFakeContext());

    expect(failed.status).toBe(500);
    expect(await failed.text()).toContain("The database isn't ready");
    expect(next.status).toBe(200);
  });

  it("migrates from the daily job on a new database, then runs it", async () => {
    const worker = await loadWorker();

    expect(await runDailyJob(worker, createFakeEnv())).toEqual(["daily job: deleted 0 expired memories"]);
  });
});
