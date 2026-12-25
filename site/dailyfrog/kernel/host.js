// 插件主機：只管登記和通知，不認得任何一個功能。
const listeners = new Map();

export const app = {
  plugins: new Map(),
  /** 章節，登記的順序就是標籤的順序。 */
  chapters: new Map(),
  /** 按鈕上的 data-act="名字" 會執行同名的動作。 */
  acts: {},
  /** 「工具」裡的項目：{ group, act, label, note?, when?, html? } */
  menu: [],

  chapter(c) { this.chapters.set(c.id, c); },
  act(name, fn) { this.acts[name] = fn; },
  tool(...items) { this.menu.push(...items); },

  on(name, fn) {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(fn);
    return () => listeners.get(name).delete(fn);
  },
  /** 一個插件出錯，不影響其他插件，也不影響存檔。 */
  emit(name, detail) {
    for (const fn of listeners.get(name) ?? []) try { fn(detail); } catch (e) { console.error(`[${name}]`, e); }
  },

  /** 裝上插件：{ id, needs?: [其他插件的 id], setup(app) } */
  use(...plugins) {
    for (const p of plugins) {
      if (this.plugins.has(p.id)) { console.error(`插件「${p.id}」重複了，略過後面那個`); continue; }
      const lack = (p.needs ?? []).filter((n) => !this.plugins.has(n));
      if (lack.length) { console.error(`插件「${p.id}」需要先裝：${lack.join("、")}`); continue; }
      try { p.setup(this); this.plugins.set(p.id, p); } catch (e) { console.error(`插件「${p.id}」裝不起來`, e); }
    }
    return this;
  },
};
