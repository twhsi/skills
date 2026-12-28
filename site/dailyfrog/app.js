// Dailyfrog Web。沒有帳號、沒有伺服器：所有內容只存在使用者自己的瀏覽器。
// 這裡只決定裝哪些插件、順序，以及存到哪個後端。寫法見 docs/插件開發.md。
import { app } from "./kernel/host.js";
import { store } from "./kernel/store.js";
import { $, root, prefs } from "./kernel/dom.js";
import { t } from "./kernel/i18n.js";
import { listen, readHash, render, status } from "./kernel/view.js";
import { listenEditor } from "./kernel/editor.js";
import { listenNine } from "./kernel/nine.js";
import { localBackend } from "./plugins/storage-local.js";
import { demoBackend } from "./plugins/storage-demo.js";
import day from "./plugins/day.js";
import week from "./plugins/week.js";
import project from "./plugins/project.js";
import visual from "./plugins/visual.js";
import yearLife from "./plugins/year-life.js";
import tools from "./plugins/tools.js";
import papers from "./plugins/papers.js";
import search from "./plugins/search.js";
import backup from "./plugins/backup.js";
import lettering from "./plugins/lettering.js";
// 筆跡動畫先不裝：注音選字、游標和選取要先在真手機上試過。要打開時，把下一行和 app.use 裡的 ink 加回去。
// import ink from "./plugins/ink.js";
import motion from "./plugins/motion.js";
import cellmenu from "./plugins/cellmenu.js";
import tabmenu from "./plugins/tabmenu.js";

const demo = new URLSearchParams(location.search).get("demo") === "1";

// index.html 裡固定的文字：data-t 換內文，data-tl 換 aria-label
document.title = t(document.title);
document.querySelectorAll("[data-t]").forEach((e) => (e.textContent = t(e.textContent)));
document.querySelectorAll("[data-tl]").forEach((e) => e.setAttribute("aria-label", t(e.getAttribute("aria-label"))));

listen(); listenEditor(); listenNine();
app.use(day, week, project, visual, yearLife, tools, papers, lettering, search, backup, motion, cellmenu, tabmenu);
// 沒裝的插件，頁首就不留它的按鈕
document.querySelectorAll(".top [data-act], #tone").forEach((b) => (b.hidden = !app.acts[b.dataset.act]));

let usable = true;
try { await store.connect(demo ? demoBackend : localBackend); } catch { usable = false; }

if (demo) {
  $(".top .save").hidden = true; // 示範內容不用備份
  $("#notice p").innerHTML = `<span class="wide-only">${t("這些內容是虛構的示範，可以隨意修改。")}</span><span class="narrow-only">${t("示範內容，離開後不會保存")}</span>`;
  $("#notice div").innerHTML = `<button class="btn" data-act="leavedemo">${t("寫自己的")}</button>`;
}
$("#notice").hidden = !demo && !!prefs.get("seen");
if (usable && !demo) navigator.storage?.persist?.().catch(() => {});

history.replaceState(null, "");
readHash(); render(); status();
setTimeout(() => (root.dataset.ready = ""), 100); // 第一次畫面不要動畫
