// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** Server-rendered HTML pages that work without JavaScript; only the root page adds its optional copy-button script. */

/** Text made safe to put in HTML, in element content or a quoted attribute. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** A whole page around `bodyHtml`, which the caller has escaped. */
export function renderPage(title: string, bodyHtml: string, status = 200, headers?: Headers): Response {
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)} · wishbox</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:3rem auto;padding:0 1rem;color:#222}button{font:inherit;padding:.4rem 1rem;margin:.2rem .4rem .2rem 0}</style></head>
<body><h1>${escapeHtml(title)}</h1>
${bodyHtml}
</body>
</html>`;
  const responseHeaders = new Headers(headers);
  responseHeaders.set("content-type", "text/html; charset=utf-8");
  return new Response(html, { status, headers: responseHeaders });
}

/** The line at the top of every signed-in page: who is signed in, and Sign out. */
export function renderSignedInHeader(email: string): string {
  return `<form method="post" action="/auth/sign-out"><p>Signed in as ${escapeHtml(email)} <button>Sign out</button></p></form>`;
}
