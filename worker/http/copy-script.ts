// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** The copy buttons on the setup and Connect pages: text that is always selectable, and a tiny optional script that copies it. */
import { escapeHtml } from "./pages";
import { SECURITY_HEADERS } from "./security-headers";

/** Shows each copy button and makes it copy its target's text. Optional: the text stays selectable without it. */
const COPY_SCRIPT =
  'for(const b of document.querySelectorAll("button[data-copy]")){b.hidden=false;b.onclick=()=>navigator.clipboard.writeText(document.getElementById(b.dataset.copy).textContent)}';

/** The script element to end a page with copy buttons. */
export const COPY_SCRIPT_HTML = `<script>${COPY_SCRIPT}</script>`;

/** Headers for a page with copy buttons: its CSP allows exactly the copy script by hash, and it is never cached. */
export async function buildCopyScriptHeaders(): Promise<Headers> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(COPY_SCRIPT));
  const scriptHash = `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;
  // no-store: after signing out, the back button mustn't show the page from the browser's cache.
  return new Headers({ "Content-Security-Policy": `${SECURITY_HEADERS["Content-Security-Policy"]}; script-src '${scriptHash}'`, "Cache-Control": "no-store" });
}

/** A copy button for the element with this id, shown only when the script runs. */
function renderCopyButton(id: string): string {
  return `<button class="button" type="button" data-copy="${id}" hidden>Copy</button>`;
}

/** Text the reader may copy, in a line. */
export function renderCopyable(id: string, text: string): string {
  return `<code id="${id}">${escapeHtml(text)}</code> ${renderCopyButton(id)}`;
}

/** A command or config file entry the reader may copy, as a dark block. */
export function renderCopyableBlock(id: string, text: string): string {
  return `<div class="snippet"><pre id="${id}">${escapeHtml(text)}</pre>${renderCopyButton(id)}</div>`;
}
