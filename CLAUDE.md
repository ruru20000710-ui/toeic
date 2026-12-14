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

## 本機預覽
```
python -m http.server 8000
```
然後開 http://localhost:8000 。
