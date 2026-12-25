// 儲存層：記憶體裡的每一頁、復原，以及接到哪個後端。
// 後端是一個物件，換掉它就能改存別的地方，畫面不用動：
//   { id, label: [完整說明, 短說明], read(), write(key, doc), remove(key), watch?(fn) }
//   read() 給出 [key, 資料] 的清單；三個方法都可以回傳 Promise。
//   watch 的 fn(key, 資料)：別處改了某一頁；key 是 null 代表整個重讀。
import { KEY, cleanDoc } from "../core.js";
import { app } from "./host.js";

const types = [[KEY, cleanDoc]];
const clean = (key, d) => (types.find(([re]) => re.test(key))?.[1] ?? cleanDoc)(key, d);
let writes = 0;

export const store = {
  docs: new Map(),
  backend: null,
  failed: false,
  undos: [],
  typing: "",

  /** 插件要存新種類的頁時登記：網址鍵的樣式，以及把任何來源整理成固定形狀的函式。 */
  type(re, tidy) { types.push([re, tidy]); },
  valid: (key) => types.some(([re]) => re.test(key)),
  clean,

  async connect(backend) {
    this.backend = backend;
    try { await this.load(); } catch (e) { this.failed = true; app.emit("saved"); throw e; }
    backend.watch?.(async (key, value) => {
      if (key === null) try { await this.load(); } catch { return; }
      else if (!this.valid(key)) return;
      else if (value) try { this.docs.set(key, clean(key, value)); } catch { return; }
      else this.docs.delete(key);
      app.emit("synced", key);
    });
  },
  async load() {
    const rows = await this.backend.read();
    this.docs.clear();
    // 壞掉的一頁不影響其他頁，原始資料留著不動
    for (const [key, value] of rows) if (this.valid(key)) try { this.docs.set(key, clean(key, value)); } catch { /* 略過 */ }
  },

  get(key) { return this.docs.get(key) ?? clean(key, {}); },
  put(key, doc) {
    if (doc) this.docs.set(key, doc); else this.docs.delete(key);
    const n = ++writes, done = (failed) => { if (n === writes || failed) { this.failed = failed; app.emit("saved", key); } };
    try {
      const r = doc ? this.backend.write(key, doc) : this.backend.remove(key);
      if (r?.then) r.then(() => done(false), () => done(true)); else done(false);
    } catch { done(true); }
  },
  /** 改一頁。tag 相同的連續打字合併成一次復原。 */
  change(key, fn, tag = "") {
    if (!tag || tag !== this.typing) this.remember([[key, this.docs.get(key)]]);
    this.typing = tag;
    const next = structuredClone(this.get(key));
    fn(next);
    this.put(key, next);
  },
  remember(step) { this.undos.push(step); if (this.undos.length > 100) this.undos.shift(); },
  undo() {
    const step = this.undos.pop();
    this.typing = "";
    if (step) for (const [key, doc] of step) this.put(key, doc);
    return !!step;
  },
};
