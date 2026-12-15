# 多益 700 衝刺 — 給 Claude 的專案說明

手機優先的靜態網站，幫使用者準備多益（TOEIC L&R），目標 700 分。部署在 GitHub Pages，沒有後端、沒有建置步驟。

## 檔案
- `index.html` / `style.css` / `app.js`：整個網站（原生 JS，不用框架）。
- `data/manifest.json`：列出題庫檔，`{"files": [...], "days": N}`。
- `data/days-XXX-YYY.json`：題庫，每個檔案最多 30 天，每天一個物件。
- `sw.js`：Service worker，網路優先、離線時用快取。
- `manifest.webmanifest`、`icon*.png`、`icon.svg`：加到手機主畫面用。
- `tools/build.py`、`tools/content/b*.py`：題庫原始內容與驗證、輸出腳本。

## 課與天
題庫原始內容以「課」為單位（`bNN.py` 的 `n` 是課號）：每課 10 個單字、1 個文法、10 題。`tools/build.py` 驗證後把**每 3 課合併成 1 天**，所以網站每天是 30 個單字、3 個文法、30 題。課數必須是 3 的倍數，否則 build 不輸出。

## 每一天的資料格式（`data/` 輸出）
```json
{"n": 1,
 "grammar": [{"tag": "parts of speech", "title": "…", "summary": "…", "points": ["…"], "examples": [{"en": "…", "zh": "…"}], "traps": ["…"]}],
 "words": [{"w": "revenue", "kk": "[ˋrɛvə͵nju]", "pos": "n.", "zh": "營收", "ex": "…", "exZh": "…", "col": "…"}],
 "passages": [{"id": "L1p1", "part": 7, "text": "…"}],
 "qs": [{"id": "L1q1", "part": 5, "pid": "", "q": "… ____ …", "opts": ["…"], "ans": 0, "focus": "考點", "zh": "中譯", "exp": "解析", "why": ["✔ …", "✘ …"]}]}
```
- `id` 前面的 `L1` 是課號，使用者的作答紀錄靠它對應，已發布的課不要改課號或題目順序。
- 每課 10 個單字、10 題：Part 2 兩題（3 個選項）、Part 5 五題、Part 6 或 Part 7 三題（共用一篇短文，`pid` 對應 `passages`）。單數課放 Part 7，雙數課放 Part 6（第 2 課例外，是 Part 7）。
- `why` 依選項順序，每個選項一句，正確答案以 ✔ 開頭，其餘以 ✘ 開頭。
- Part 6 短文的空格寫成 `--[1]--`、`--[2]--`、`--[3]--`，題目的 `q` 寫成 `Blank [1]`。
- 所有中文用台灣繁體中文。KK 音標用台灣教科書格式（重音符號 ˋ ͵ 放在音節前）。

## 規則
- 單字不可以和之前任何一課重複，題目句子也不重複；`tools/build.py` 會檢查，失敗就不輸出。
- 題目解析不要寫「(A)」這類選項字母，build 會重新排列選項位置讓答案平均分布（Part 2 除外）。
- 進度只存在瀏覽器 localStorage（key `toeic700-site-v1`），用「進度 → 匯出／匯入備份」搬移。
- Day 1 的日期存在使用者的資料裡，每天解鎖一天；「預習」可看之後的單字和文法，測驗到當天才開放。要準備到哪天由使用者在「預習」頁自選（存在 `until`），沒有天數上限。

## 補題庫
補多少天由使用者決定（例如「補題庫到 Day 45」），不固定 30 天；要補的課數 = 天數 × 3。
1. 在 `tools/content/` 新增下一批 `bNN.py`（格式照現有檔案，`DAYS` 清單，一次補 3 課的倍數，30 課 = 10 天）。
2. 執行 `python tools/build.py`，通過驗證後會更新 `data/`。
3. commit 並 push，GitHub Pages 會自動更新。

## 自動補題庫（雲端排程）
- **目標天數：60**（達到後排程就不再新增；想補更多，直接改這個數字）
- 目的：讓使用者在「預習」永遠看得到今天之後 30 天，所以題庫要一直比今天多 30 天以上。
- 每次執行補 2 天（6 課），一個 `bNN.py` 放 3 課（1 天），檔名接著現有最大編號。
- 寫法、難度、解析風格照 `b06.py`～`b09.py`：Part 2 三個選項、答案位置自己輪流放（build 不會重排 Part 2）；Part 5 選項四個；短文情境要像多益（公告、電子郵件、廣告、報導）。
- 每課的文法 `tag` 不可和之前任何一課重複；單字必須是多益常見字，不可和之前重複。

### 文法主題規劃（課號：主題）
- 43 hard / hardly、late / lately（形近副詞）；44 rise / raise、lie / lay（及物與不及物）；45 授與動詞 give / offer / send + 人 + 物
- 46 狀態動詞不用進行式；47 used to / be used to / be accustomed to；48 複合關係詞 whoever / whatever / whenever
- 49 關係副詞 where / when / why；50 介系詞 + which / whom；51 受詞補語 keep / find / consider + 受詞 + 形容詞
- 52 讓步 regardless of / even though / even if；53 因果 due to / owing to / as a result of；54 目的 so that / in order to / so as to
- 55 except / besides / apart from；56 while / during / meanwhile；57 倍數與 as…as / the same as
- 58 多益常考片語動詞；59 否定問句與附加問句（Part 2）；60 直述句與建議句的回應（Part 2）
- 61-90（Day 21-30）進階與綜合複習，每課一個主題，`tag` 加上 review 前綴避免重複，例如 `review: parts of speech`：
  61 詞性綜合 62 主動詞一致進階 63 時態綜合 64 被動語態進階 65 關係代名詞進階 66 連接詞與介系詞綜合 67 不定詞與動名詞進階 68 比較級進階 69 代名詞進階 70 分詞綜合 71 介系詞片語綜合 72 假設語氣進階 73 倒裝與強調 74 名詞子句進階 75 數量詞與冠詞綜合 76 轉折副詞（Part 6） 77 Part 6 插句策略 78 Part 7 推論題 79 Part 7 同義改寫 80 Part 7 多篇閱讀與文意 81 易混淆單字（affect / effect 等） 82 商務搭配詞 83 動詞 + 介系詞進階 84 形容詞 + 介系詞 85 副詞位置 86 平行結構 87 省略與代替（so / not / do so） 88 Part 2 間接回答綜合 89 Part 5 時間管理與刪去法 90 總複習
- 91-150（Day 31-50）第二輪進階：第 91 課對應第 1 課的主題、第 92 課對應第 2 課……依序到第 150 課對應第 60 課。`tag` 用 `advanced: 原主題`，要有新的例句、新的陷阱和更難的題目，句子不可和舊課重複。
- 151-180（Day 51-60）實戰綜合：每課混合 3 到 4 個文法點，題目難度接近正式多益，`tag` 用 `mixed practice 1` 到 `mixed practice 30`，文法課的重點寫這一課混合了哪些考點和解題順序。

## 本機預覽
```
python -m http.server 8000
```
然後開 http://localhost:8000 。
