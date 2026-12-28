// 後端：示範內容，只放在記憶體，離開就沒了。
import { fmtDate } from "../core.js";
import { t, lang } from "../kernel/i18n.js";

export const demoBackend = {
  id: "demo",
  label: [t("示範，不會保存"), t("示範")],
  async read() { 
    const { demoDocs } = await import("../demo.js"), col = { "zh-Hans": 1, en: 2, ja: 3 }[lang];
    const own = new Map(col ? (await import("../lang-demo.js")).ROWS.map((r) => [r[0], r[col]]) : []);
    return Object.entries(demoDocs(fmtDate(new Date()), (s) => own.get(s) ?? t(s)));
  },
  write() {},
  remove() {},
};
