// 後端：示範內容，只放在記憶體，離開就沒了。
import { fmtDate } from "../core.js";

export const demoBackend = {
  id: "demo",
  label: ["示範，不會保存", "示範"],
  async read() { const { demoDocs } = await import("../demo.js"); return Object.entries(demoDocs(fmtDate(new Date()))); },
  write() {},
  remove() {},
};
