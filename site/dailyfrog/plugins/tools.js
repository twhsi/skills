// 「工具」選單，以及裡面的小功能：復原、複製、列印、分享、示範、說明。
import { app } from "../kernel/host.js";
import { store } from "../kernel/store.js";
import { $, narrow, prefs } from "../kernel/dom.js";
import { chapter, dialog, toast, undo } from "../kernel/view.js";
import { t, lang, LANGS, setLang, helpText } from "../kernel/i18n.js";

const GROUPS = { page: t("這一頁"), look: t("外觀"), data: t("備份"), help: t("說明") };
const row = (i) => i.html?.() ?? `<button data-act="${i.act}">${i.label}${i.note ? `<small>${i.note}</small>` : ""}</button>`;
function menu() {
  const list = (g) => app.menu.filter((i) => i.group === g && (!i.when || i.when())).map(row).join(""), danger = list("danger");
  dialog(`<h2 tabindex="-1" autofocus>${t("工具")}</h2>${Object.entries(GROUPS).map(([g, name]) => [name, list(g)]).filter(([, x]) => x).map(([name, x]) => `<h3 class="group">${name}</h3><div class="list">${x}</div>`).join("")}${danger ? `<div class="list danger"><h3>${t("刪除")}</h3>${danger}</div>` : ""}<div class="bar"><button class="btn" data-act="closedialog">${t("關閉")}</button></div>`);
}
async function copy(text, ok) { try { await navigator.clipboard.writeText(text); toast(ok); } catch { toast(t("這個瀏覽器不允許複製")); } }
async function share() {
  const url = location.origin + location.pathname, data = { title: t("Dailyfrog 九宮手帳"), text: t("用九宮格寫一天、一週、一年和一百年。"), url };
  if (navigator.share && narrow.matches) { try { await navigator.share(data); } catch { /* 使用者取消 */ } } else copy(url, t("網址已複製。只分享工具，不含你寫的內容"));
}
function help() {
  dialog(helpText ? helpText + `<div class="bar"><button class="btn main" data-act="closedialog">${t("知道了")}</button></div>` : `<h2 tabindex="-1" autofocus>Dailyfrog 怎麼用</h2><p>點任何一格就能寫，內容會自動儲存。</p>
    <ul><li><b>日</b>：把事情放進時段，晚上在右下角寫日記；右側的「本週日記」一頁看七天，也可以直接寫。看今天時，「現在」會標出目前的時段。想先挑一件最該完成的事，可以在「工具」打開「今天的青蛙」。</li><li><b>週</b>：用八個主題回顧一週；新的一週還空白時，可以把上次的內容整份帶過來。「週行程」看七天，「六弦」回答六個問題。</li><li><b>專案、年、百年</b>：中心寫主題，外圍寫八個面向。滑鼠移到格子上（手機不用），按右下角的「展開」，可以再拆成九宮，按中間那格的「返回」回上一層；裡面寫過的格子會有小九宮圖示。「81 宮」一次看兩層。「年」右側的「視覺年計劃」可以一年放一張圖，「Business Plan」寫這一年的經營計劃，按「＋」再加自己的九宮頁。</li></ul>
    <h3>勾選項</h3><p>書寫時按「勾選項」，這一行前面會多一個方框，再按一次就拿掉。按 Enter 接著寫下一項，在空的那一項按 Enter 就結束。</p>
    <h3>快捷鍵</h3><ul><li>方向鍵移動格子，Enter 開始寫，Esc 回到格子</li><li>⌘Z 或 Ctrl+Z 復原，/ 搜尋</li></ul>
    <h3>右鍵選單</h3><p>在專案、年、百年和週檢視的格子上按右鍵（手機長按），可以複製整格連同下面的九宮、貼到別格、換顏色、和別格交換位置、移到下一層，或把文字複製到別的 App。在右側的標籤上按右鍵，可以改名、複製一份、前後移動或刪除。每個動作都能復原。</p>
    <h3>你的內容存在哪裡</h3><p>只存在你現在用的這個瀏覽器，不會上傳，網站主人也看不到。因此：</p>
    <ul><li>換手機、電腦或瀏覽器，內容不會跟著過去。</li><li>清除瀏覽資料會一起刪掉；無痕視窗關閉後就沒了。</li><li>Safari 可能清掉七天沒有使用的網站資料。常用的話，請加入主畫面，並定期下載備份。</li><li>和別人共用電腦時，對方打開同一個瀏覽器就看得到。</li></ul>
    <p>網頁版和 Mac 版的 Dailyfrog 各自獨立，內容不會同步。</p><div class="bar"><button class="btn main" data-act="closedialog">知道了</button></div>`);
}
const demo = () => store.backend.id === "demo";

export default {
  id: "tools",
  setup() {
    for (const [name, fn] of Object.entries({
      menu, help, share, undo, copymd: () => copy(chapter().markdown?.() ?? "", t("這一頁已複製")), print: () => window.print(), closedialog() {},
      demo: () => (location.href = location.pathname + "?demo=1"), leavedemo: () => (location.href = location.pathname),
      gotit() { $("#notice").hidden = true; prefs.set("seen", "1"); },
    })) app.act(name, fn);
    app.tool({ group: "look", html: () => `<div class="pick langs"><span>${t("語言")}</span><div class="seg">${Object.entries(LANGS).map(([l, name]) => `<button data-set-lang="${l}" lang="${l}" aria-pressed="${l === lang}">${name}</button>`).join("")}</div></div>` });
    document.addEventListener("click", (e) => { const b = e.target.closest("[data-set-lang]"); if (b && b.dataset.setLang !== lang) setLang(b.dataset.setLang); });
    app.tool(
      { group: "page", act: "undo", label: t("復原上一步") },
      { group: "page", act: "copymd", label: t("把這一頁複製成文字（Markdown）") },
      { group: "page", act: "print", label: t("列印這一頁") },
      { group: "help", act: "leavedemo", label: t("離開示範，開始寫自己的"), when: demo },
      { group: "help", act: "demo", label: t("看示範"), note: t("用虛構內容，不影響你寫的"), when: () => !demo() },
      { group: "help", act: "help", label: t("使用說明與隱私") },
    );
  },
};
