"""把霞鶩文楷拆成網頁用的小檔，補 Dailyfrog 手寫字型缺的簡體字，輸出 site/dailyfrog/fonts/hans-*.woff2 和 hans.css。
用法：python -I scripts/make-dailyfrog-hans.py <放 LXGWWenKai-Regular.ttf 和 OFL-LXGWWenKai.txt 的資料夾>
需要 fonttools 和 brotli。字型來源（SIL OFL 1.1，允許拆成網頁字型）：https://github.com/lxgw/LxgwWenKai
芫荽和文楷都改自 Klee，字面大小、粗細相同，所以用同一個 size-adjust，簡繁混打看不出接縫。
要在 make-fonts.py 之後跑：先讀 fonts.css，才知道芫荽有哪些字。"""
import pathlib, re, shutil, subprocess, sys
from concurrent.futures import ProcessPoolExecutor
from fontTools import subset
from fontTools.ttLib import TTFont

src = pathlib.Path(sys.argv[1]); app = pathlib.Path(__file__).resolve().parent.parent / "site/dailyfrog"; out = app / "fonts"
FAMILY, FONT = "Dailyfrog Hans", src / "LXGWWenKai-Regular.ttf"

def ranges(cs):
    r = []
    for c in sorted(cs):
        if r and c == r[-1][1] + 1: r[-1][1] = c
        else: r.append([c, c])
    return ",".join(f"U+{a:x}" if a == b else f"U+{a:x}-{b:x}" for a, b in r)
def covered(css, family):
    got = set()
    for block in re.findall(r"@font-face\{.*?\}", css):
        if f'"{family}"' in block:
            for part in re.search(r"unicode-range:([^;}]+)", block)[1].split(","):
                a, _, z = part.strip()[2:].partition("-"); got.update(range(int(a, 16), int(z or a, 16) + 1))
    return got
def gb(lo, hi):
    got = []
    for h in range(lo, hi + 1):
        for l in range(0xA1, 0xFF):
            try: got.append(ord(bytes([h, l]).decode("gb2312")))
            except UnicodeDecodeError: pass
    return got
def frequent():
    """make-fonts.py 的常用字表轉成簡體，當作常用程度的順序；沒有這個檔就照國標順序。"""
    tool = pathlib.Path.home() / "Downloads/dailyfrog/tools/make-fonts.py"
    if not tool.exists(): return []
    text = re.search(r'COMMON = """(.*?)"""', tool.read_text(encoding="utf8"), re.S)[1].replace("\n", "")
    js = "function run(a){return ObjC.unwrap($(a[0]).stringByApplyingTransformReverse('Hant-Hans',false))}"
    return [ord(c) for c in subprocess.run(["osascript", "-l", "JavaScript", "-e", js, text], capture_output=True, text=True, check=True).stdout.strip()]
def cut(chars, name):
    o = subset.Options(); o.hinting = False; o.flavor = "woff2"; o.drop_tables += ["DSIG", "vhea", "vmtx"]; o.name_IDs = ["*"]; o.notdef_outline = True
    f = subset.load_font(str(FONT), o); s = subset.Subsetter(o); s.populate(unicodes=chars); s.subset(f)
    for rec in list(f["name"].names):
        if rec.nameID in (1, 3, 4, 6, 16, 17, 18, 20, 21, 25): f["name"].removeNames(nameID=rec.nameID)
    for i, v in ((1, FAMILY), (3, f"{FAMILY} {name}"), (4, FAMILY), (6, FAMILY.replace(" ", ""))): f["name"].setName(v, i, 3, 1, 0x409)
    path = out / f"{name}.woff2"; subset.save_font(f, str(path), o); return path.stat().st_size

if __name__ == "__main__":
    have, read = set(TTFont(FONT).getBestCmap()), covered((out / "fonts.css").read_text(encoding="utf8"), "Dailyfrog Read")
    first, one, two, used, blocks = frequent(), gb(0xB0, 0xD7), gb(0xD8, 0xF7), set(), []
    level1 = set(one)
    def add(cs, size):
        cs = [c for c in dict.fromkeys(cs) if c in have and c not in used]; used.update(cs)
        blocks.extend(cs[i:i + size] for i in range(0, len(cs), size))
    # 前面幾塊是芫荽沒有的簡體字，繁體使用者混打時只會下載這些；後面是簡體介面整頁用的字
    add([c for c in [*first, *one] if c in level1 and c not in read], 260)
    add([c for c in two if c not in read], 330)
    add([*range(0x3000, 0x3020), *range(0xFF01, 0xFF5F), 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, *[c for c in [*first, *one] if c in level1]], 330)
    add(two, 420)
    add([c for c in range(0x4E00, 0xA000) if c not in read], 420)
    for f in out.glob("hans-*.woff2"): f.unlink()
    names = [f"hans-{i:02d}" for i in range(len(blocks))]
    with ProcessPoolExecutor(6) as pool: sizes = list(pool.map(cut, blocks, names))
    css = ["/* 由 scripts/make-dailyfrog-hans.py 產生，不要手改。授權見 OFL-LXGWWenKai.txt */"]
    css += [f'@font-face{{font-family:"{FAMILY}";src:url("{n}.woff2") format("woff2");font-display:swap;size-adjust:83%;unicode-range:{ranges(b)}}}' for n, b in zip(names, blocks)]
    (out / "hans.css").write_text("\n".join(css) + "\n", encoding="utf8")
    shutil.copy(src / "OFL-LXGWWenKai.txt", out)
    print(len(blocks), "塊", sum(sizes) // 1024, "KB，最大", max(sizes) // 1024, "KB，字數", len(used), "前四塊", [s // 1024 for s in sizes[:4]])
