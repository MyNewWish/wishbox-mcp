// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** Server-rendered HTML pages that work without JavaScript; only the copy buttons add their optional script. */

/** Text made safe to put in HTML, in element content or a quoted attribute. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** wishbox's mark: a gift box, drawn in the accent colour. */
const LOGO =
  '<svg width="28" height="28" viewBox="0 0 32 32" fill="none" stroke="#0F766E" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="24" height="17" rx="3"/><path d="M2 11h28M16 11v17"/><path d="M16 11c-2-5-8-6-8-2s6 2 8 2c2 0 8 2 8-2s-6-3-8 2z"/></svg>';

/** The one stylesheet every page inlines: phone first, then wider screens from 720 px. Touch targets are at least 44 px. */
const STYLESHEET = `*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;background:#F5F5F3;color:#18181B;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:#0F766E}a:hover{color:#115E59}
h1,h2,h3,p,pre,ul{margin:0}
h1{font-size:26px;font-weight:700;letter-spacing:-.3px;line-height:1.2}
h2{font-size:20px;font-weight:700;line-height:1.3}
code,pre{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
code{font-size:.9em;overflow-wrap:anywhere}
pre{padding:12px 14px;border-radius:8px;background:#F4F4F2;font-size:13px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}
ul{padding-left:20px}
.muted{color:#52525B;font-size:15px}
.small{color:#71717A;font-size:13px}
button,.button{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:44px;padding:0 16px;border:1px solid #D4D4D0;border-radius:10px;background:#fff;color:#18181B;font:inherit;font-size:15px;font-weight:500;text-decoration:none;cursor:pointer}
button:hover,.button:hover{background:#F4F4F2;color:#18181B}
.primary{background:#0F766E;border-color:#0F766E;color:#fff;font-weight:600}
.primary:hover{background:#115E59;color:#fff}
.danger{background:#B42318;border-color:#B42318;color:#fff;font-weight:600}
.danger:hover{background:#912018;color:#fff}
.quiet{border-color:transparent;background:transparent;color:#3F3F46}
.quiet.red{color:#B42318}
.card{background:#fff;border:1px solid #E4E4E0;border-radius:12px;padding:16px}
.notice{padding:12px 16px;border-radius:10px;background:#E6F2F0;color:#0F5F58;font-size:14px;font-weight:500}
.notice.error{background:#FEF3F2;color:#7A271A}
.notice.warn{background:#FFF7E6;color:#7A4B00;font-weight:400}
input[type=search],textarea{width:100%;min-height:48px;padding:12px 14px;border:1px solid #D4D4D0;border-radius:10px;background:#fff;color:inherit;font:inherit;font-size:16px}
textarea{resize:vertical}
label{font-size:13px;font-weight:600;color:#52525B}
.brand{display:flex;align-items:center;gap:8px;color:#18181B;font-size:19px;font-weight:700;letter-spacing:-.3px;text-decoration:none}
.brand:hover{color:#18181B}
.narrow{max-width:26rem;min-height:100vh;margin:0 auto;padding:32px 16px;display:flex;flex-direction:column;justify-content:center;gap:24px}
.narrow:has(.setup){max-width:44rem;justify-content:flex-start}
.narrow>.brand{justify-content:center;font-size:24px}
.narrow>.card{padding:28px 20px;border-radius:14px;display:flex;flex-direction:column;gap:16px}
.narrow form{display:flex;flex-wrap:wrap;gap:8px}
.provider{width:100%;min-height:52px;font-size:16px;font-weight:600}
.setup h2{margin-top:8px}.setup h3{font-size:16px}
.bar{background:#fff;border-bottom:1px solid #E4E4E0}
.bar-in{max-width:1040px;margin:0 auto;padding:8px 16px 0;display:grid;grid-template-columns:1fr auto;grid-template-areas:"brand who" "tabs tabs";align-items:center}
.bar .brand{grid-area:brand;min-height:48px}
.who{grid-area:who;display:flex;align-items:center;gap:12px}
.who button{font-size:14px}
.email{display:none;color:#52525B;font-size:14px}
.tabs{grid-area:tabs;display:grid;grid-template-columns:1fr 1fr}
.tabs a{display:flex;justify-content:center;align-items:center;min-height:48px;border-bottom:3px solid transparent;color:#52525B;font-size:15px;font-weight:500;text-decoration:none}
.tabs a[aria-current]{border-color:#0F766E;color:#0F5F58;font-weight:600}
.wide{max-width:1040px;margin:0 auto;padding:20px 16px 40px;display:flex;flex-direction:column;gap:16px}
.head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.head p{margin-top:4px;font-size:14px}
.open form{display:flex;flex-direction:column;gap:10px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.search{display:flex;gap:8px}
.search input{flex:1 1 auto;min-width:0}
.chips,.apps{display:flex;gap:8px;overflow-x:auto;margin:0 -16px;padding:0 16px}
.chips a,.apps a{flex:0 0 auto;display:flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid #D4D4D0;border-radius:999px;background:#fff;color:#3F3F46;font-size:14px;font-weight:500;text-decoration:none}
.chips a[aria-current],.apps a[aria-current]{background:#18181B;border-color:#18181B;color:#fff}
.notes{display:flex;flex-direction:column;gap:10px}
.note{display:flex;flex-direction:column;gap:6px}
.note.open{border-color:#0F766E}
.note .body{display:flex;flex-direction:column;gap:6px;min-width:0}
.heading{font-size:16px;font-weight:600;line-height:1.4;overflow-wrap:anywhere}
.rest{color:#3F3F46;font-size:15px;white-space:pre-wrap;overflow-wrap:anywhere}
.meta{display:flex;flex-wrap:wrap;gap:4px 16px;color:#71717A;font-size:13px}
.id{font-size:12px}
.actions{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:4px;border-top:1px solid #F0F0EC}
.confirm{display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:8px;background:#FEF3F2;color:#7A271A}
.empty{padding:40px 20px;border:1px dashed #D4D4D0;border-radius:12px;color:#52525B;text-align:center}
.older{width:100%;color:#0F766E;font-weight:600}
.url{display:flex;flex-direction:column;gap:10px}
.app code{padding:2px 6px;border-radius:6px;background:#F4F4F2}
.url code{padding:10px 12px;border-radius:8px;background:#F4F4F2;word-break:break-all}
.connect{display:flex;flex-direction:column;gap:16px}
.app{display:flex;flex-direction:column;gap:16px;padding:18px 16px}
.step{display:flex;flex-direction:column;gap:8px}
.step h3{color:#52525B;font-size:14px;font-weight:600}
.snippet{display:flex;flex-direction:column;gap:8px}
.snippet pre{background:#18181B;color:#F4F4F5;white-space:pre;overflow-x:auto;overflow-wrap:normal}
.snippet pre[id$="-line"]{background:#F4F4F2;color:inherit;white-space:pre-wrap;overflow-wrap:anywhere}
.commands{display:flex;flex-direction:column;gap:12px;font-size:14px}
.commands ul{display:grid;gap:8px 24px;padding:0;list-style:none}
.commands li code{color:#0F5F58}
details{color:#52525B}
summary{min-height:44px;display:flex;align-items:center;cursor:pointer}
details>*+*{margin-top:8px}
@media (min-width:720px){
h1{font-size:30px}
.narrow>.card{padding:36px 32px}
.bar-in{display:flex;flex-wrap:wrap;gap:8px 28px;min-height:64px;padding:0 24px}
.tabs{display:flex;flex:1 1 auto;gap:4px}
.tabs a{min-height:44px;padding:0 14px;border:0;border-radius:8px}
.tabs a:hover{background:#F4F4F2}
.tabs a[aria-current]{background:#E6F2F0}
.email{display:inline}
.wide{padding:32px 24px 64px;gap:20px}
.chips{flex-wrap:wrap;margin:0;padding:0;overflow:visible}
.note{flex-direction:row;align-items:flex-start;justify-content:space-between;gap:16px;padding:16px 18px}
.note .body{flex:1 1 auto}
.note.open{flex-direction:column;align-items:stretch}
.actions{display:flex;margin:0;border:0}
.pair{display:flex;justify-content:flex-end}
.confirm{flex:1 1 auto;flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:space-between}
.older{width:auto;align-self:flex-end}
.url{flex-direction:row;flex-wrap:wrap;align-items:center;gap:12px}
.url code{flex:1 1 320px}
.connect{flex-direction:row;align-items:flex-start;gap:20px}
.apps{flex:0 0 240px;flex-direction:column;gap:4px;margin:0;padding:0;overflow:visible}
.apps a{border-color:transparent;border-radius:10px;background:transparent;color:#18181B;font-size:15px}
.apps a:hover{background:#ECECE9}
.apps a[aria-current]{background:#fff;border-color:#0F766E;color:#18181B;font-weight:600}
.app{flex:1 1 auto;min-width:0;padding:24px}
.snippet{position:relative}
.snippet pre{padding-right:92px}
.snippet pre[id$="-line"]+button{border-color:#D4D4D0;background:#fff;color:#18181B}
.snippet button{position:absolute;top:8px;right:8px;min-height:32px;padding:0 12px;border-color:#3F3F46;border-radius:6px;background:#27272A;color:#F4F4F5;font-size:13px}
.commands{padding:20px 24px}
.commands ul{grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}
}`;

/** A whole HTML document around `bodyHtml`, which the caller has escaped. */
function renderDocument(title: string, bodyHtml: string, status: number, headers?: Headers): Response {
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)} · wishbox</title>
<style>${STYLESHEET}</style></head>
<body>
${bodyHtml}
</body>
</html>`;
  const responseHeaders = new Headers(headers);
  responseHeaders.set("content-type", "text/html; charset=utf-8");
  return new Response(html, { status, headers: responseHeaders });
}

/** A page with no one signed in (sign-in, setup, consent, a refusal): `bodyHtml`, which the caller has escaped, in one card. */
export function renderPage(title: string, bodyHtml: string, status = 200, headers?: Headers): Response {
  return renderDocument(title, `<main class="narrow"><p class="brand">${LOGO}wishbox</p>\n<div class="card"><h1>${escapeHtml(title)}</h1>\n${bodyHtml}\n</div></main>`, status, headers);
}

/** The pages a signed-in email moves between with the top bar, by their address. */
const SIGNED_IN_TABS = [
  ["/memories", "Notes"],
  ["/connect", "Connect"],
] as const;

/** What a signed-in page shows: its main content, which the caller has escaped, under the top bar. */
export interface SignedInPage {
  title: string;
  email: string;
  /** The tab this page belongs to. */
  tabUrl: (typeof SIGNED_IN_TABS)[number][0];
  mainHtml: string;
  status?: number;
  headers?: Headers;
}

/** A signed-in page: the top bar (wishbox, Notes and Connect, the email and Sign out), then its content. */
export function renderSignedInPage(page: SignedInPage): Response {
  const tabs = SIGNED_IN_TABS.map(([url, name]) => `<a href="${url}"${url === page.tabUrl ? ' aria-current="page"' : ""}>${name}</a>`).join("");
  const bar = `<header class="bar"><div class="bar-in">
<a class="brand" href="/memories">${LOGO}wishbox</a>
<nav class="tabs" aria-label="Main">${tabs}</nav>
<div class="who"><span class="email">${escapeHtml(page.email)}</span><form method="post" action="/auth/sign-out"><button class="button">Sign out</button></form></div>
</div></header>`;
  return renderDocument(page.title, `${bar}\n<main class="wide">\n${page.mainHtml}\n</main>`, page.status ?? 200, page.headers);
}
