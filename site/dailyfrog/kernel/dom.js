// 到處都用得到的小工具。
export const root = document.documentElement;
export const $ = (s) => document.querySelector(s);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const icon = (name) => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
export const FROG = '<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#frog"/></svg>';
/** 與 app.css 的 860px 相同。 */
export const narrow = matchMedia("(max-width: 860px)");
/** 勾選項的記號：「- [ ] 」 */
export const MARK = /^(\s*[-*] \[)( |x|X)(\] ?)/;
export const PREFIX = "dailyfrog-web:v1:";
/** 介面偏好（紙色、看過說明）。存不進去也沒關係。 */
export const prefs = {
  get(k) { try { return localStorage.getItem(PREFIX + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(PREFIX + k, v); } catch { /* 只是偏好 */ } },
};
