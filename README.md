# 蟹堡研究室

給研究生用的小工具：把研究專案拆成事項、用番茄鐘專注賺金幣，再用金幣扭蛋佈置自己的像素餐廳。

依照三個階段（Sprint）完成，每個階段都是一個獨立的網頁，放在各自的資料夾：

| 資料夾 | 階段 | 內容 |
|---|---|---|
| `stage1/` | 第一階段 | 頁面框架（專案／成果／扭蛋三個頁面），以及目標事項管理：專案和事項的新增、編輯、刪除 |
| `stage2/` | 第二階段 | 第一階段的功能，加上任務完成狀態、專注計時器（番茄鐘，時間可自訂到秒）和金幣 |
| `stage3/` | 第三階段 | 第二階段的功能，加上進度條、扭蛋，以及可以自由擺放、拖曳道具的像素餐廳 |

## 怎麼打開

不需要安裝任何東西。

1. 下載程式碼：

   ```
   git clone https://github.com/hwupu/115A-535519-Agile-Final.git
   ```

   沒有 Git 的話，也可以在 GitHub 頁面按「Code → Download ZIP」，下載後解壓縮。

2. 進到想看的階段資料夾，用瀏覽器（Chrome、Edge、Firefox 或 Safari）打開 `index.html`。例如直接雙擊 `stage3/index.html`。

有網路時會載入網頁字型；沒有網路也能使用，只是字型會換成電腦內建的字型。

### 選用：用本機伺服器打開

如果想用 `http://localhost` 的網址打開，可以用下面任一種方式（以第三階段為例），在 repo 根目錄執行：

- Windows PowerShell：`powershell -ExecutionPolicy Bypass -File serve.ps1 -Port 8103 -Root stage3`，再打開 http://localhost:8103
- 有安裝 Python：`python -m http.server 8000`，再打開 http://localhost:8000/stage3/
- 有安裝 Node.js：`npx serve . -l 8000`，再打開 http://localhost:8000/stage3/

三個階段共用 repo 根目錄 `assets/` 裡的圖片，所以 Python 和 Node.js 要從 repo 根目錄啟動，不要只指定階段資料夾。

## 怎麼使用

- **語言 / Language**：三個階段都支援繁體中文與英文。用側邊欄（手機版在頂部）的語言選單即時切換；首次開啟會依瀏覽器偏好選擇支援的語言，之後會記住你的選擇。切換不會重設計時器、清除尚未送出的表單，或翻譯你自行輸入的專案與事項。
- **專案**：新增研究專案，再把專案拆成一件件事項；可以編輯、刪除，刪除後能按「復原」。
- **番茄鐘**（第二、三階段）：點事項名稱進入計時器。預設專注 25 分鐘、休息 5 分鐘；直接點番茄上的時間，或在「時間設定」就能修改，可以設定到秒。
- **金幣**：完成一輪專注 +50；專注時離開頁面 −10。
- **成果**（第三階段）：依照已完成的事項顯示每個專案的進度條。
- **扭蛋**（第三階段）：一次 100 金幣。抽到的道具可以選擇要不要擺進餐廳，同一種道具抽到幾個就能擺幾個；在餐廳裡直接拖曳就能移動位置。

## 資料存在哪裡

資料存在你自己瀏覽器的 localStorage，不會上傳到任何地方，每個人的資料互不影響。

- 每個階段的資料分開存。
- 語言偏好存在 `tomato-lab-language`；透過同一個網站來源（例如同一個 localhost 連接埠）開啟的三個階段共用此偏好。瀏覽器禁止儲存時，仍可在當次頁面切換語言。
- 換瀏覽器、清除瀏覽資料，或改用其他網址打開（例如雙擊檔案和用 localhost 打開），資料都會分開；第一次打開時會看到範例專案。

## 檔案說明

- `stageN/index.html`：該階段的 HTML 頁面和 JavaScript 程式。
- `stageN/styles.css`：該階段的 CSS 樣式，由同資料夾的 `index.html` 載入。
- `stageN/translations.js`：該階段的 `en` 與 `zh-TW` 翻譯字典，使用語意鍵值與 `{name}` 形式的參數。
- `assets/i18n.js`、`assets/i18n.css`：共用的語言偵測、偏好儲存、文字與無障礙標籤翻譯，以及語言選單樣式；不需要套件或建置程序，直接開啟檔案也能使用。
- `stageN/burger.png`：網站 icon。
- `assets/`：三個階段共用的圖片。`clip-01`～`04` 是扭蛋機動畫（待機、搖晃、轉動、掉出扭蛋），`item-01`～`20` 是 20 種扭蛋道具，`bg.jpg` 是餐廳背景。
- `serve.ps1`：Windows 用的簡易本機伺服器（選用）；只伺服一個階段資料夾時，`/assets/` 會自動改從 repo 根目錄的 `assets/` 讀取。

## English quick start

Burger Lab helps research students organize projects and tasks, earn coins with a Pomodoro timer, and decorate a pixel restaurant with gacha prizes. Each `stage1/`, `stage2/`, and `stage3/` folder is a standalone version; stage 3 includes all features.

Open `stage3/index.html` directly in your browser, or run `python3 -m http.server 8000` from the repository root and visit http://localhost:8000/stage3/. No installation or build is required. Select **English** in the **語言 / Language** menu to change the interface immediately. The selection is remembered; your own project and task text stays as entered.

Project data is saved separately for each stage in your browser. Finish a focus session to earn 50 coins; leaving the page during a focus session costs 10 coins. A gacha draw costs 100 coins, and collected items can be placed and dragged around your restaurant in stage 3.

## 驗證 / Verification

有安裝 Node.js 22 以上時，可從 repo 根目錄執行：

- `node --test tests/i18n.test.cjs`：檢查語言偵測、偏好儲存、儲存空間不可用、翻譯鍵值與參數、範例資料保護。
- `node tests/browser-i18n.cjs`：用本機 Chrome／Chromium 檢查三個階段的切換、表單、計時器、扭蛋與手機版寬度。會啟動暫時的本機伺服器與獨立瀏覽器設定檔；若找不到瀏覽器，可用 `CHROME_PATH` 環境變數指定執行檔。

The first command runs dependency-free localization tests. The second runs browser integration checks using a local Chrome or Chromium installation, a temporary localhost server, and an isolated browser profile. Set `CHROME_PATH` if Chrome is not in a standard location.
