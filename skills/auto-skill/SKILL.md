---
name: auto-skill
description: "跨專案輕量知識庫與跨技能經驗系統。開發任務開工前自動檢索輕量 _index.json、跨專案檢索與對應技能經驗，任務結束或用戶滿意時以 Update-First 原則更新領域手冊，並透過內建零依賴腳本強制維持雙目錄邊界、YAML Frontmatter、單檔體積預算與 0 警告索引。"
---

# Auto-Skill 治理版知識與經驗系統

## 0. 優先序與全域規則邊界
- **專案規範優先**：若當前專案的 `.agents/AGENTS.md` 或 `AGENTS.md` 另有專屬知識庫規範，以該專案文件為準；否則一律遵守本技能協議。
- **讀寫邊界**：讀取時當前專案與全域 `~/.agents/` 的 `_index.json` 都要讀；**寫入**仍優先維護當前專案目錄下的 `knowledge-base/` 與 `experience/`，僅當使用者明確要求記錄跨所有專案的環境心得（或專案無知識庫目錄）時，才寫入本機全域 `~/.agents/`。

---

## 1. 開工檢索流程（讀輕量目錄，不盲開全文）

### A. 跨技能經驗載入（使用非 `auto-skill` 技能時）
1. 讀取當前專案 `experience/_index.json`，並同時讀取 `~/.agents/experience/_index.json`。
2. 比對 `entries` 中的 `skillId` 或 `aliases`，命中則讀取對應 `experience/skill-<id>.md`（同對話已讀過不重讀）。
3. 回覆中簡要提示：`我已讀取經驗：skill-xxx.md`。

### B. 知識庫檢索（首回合或話題切換時）
1. 讀取當前專案 `knowledge-base/_index.json`（v2 輕量目錄）。
2. 依使用者問題語意與 `title`、`summary`、`keywords`、`sections` 挑出最相關的 **1～3 份領域手冊**精讀，並在回覆提示：`我已讀取知識庫：xxx.md`。
3. 若需精確查找報錯碼、API 參數或跨手冊關鍵字，執行專案的 `npm run search:kb -- <關鍵字>`；若專案未設定該指令，直接執行本技能內建檢索腳本：
   ```bash
   node "<skill-dir>/scripts/search-kb.mjs" <關鍵字1> [關鍵字2]
   ```
   *(註：`<skill-dir>` 為本 `SKILL.md` 所在資料夾，例如 `~/.agents/skills/auto-skill`。)*
4. **跨專案檢索**：準備實作新功能、串接外部服務（Cloudflare／Supabase／Gemini API／Chrome 擴充功能等），或本專案知識庫查不到答案的難題時，提計畫前必先執行跨專案搜尋（建議中、英文關鍵字各試一組）：
   ```bash
   node "<skill-dir>/scripts/search-kb.mjs" --all <關鍵字1> [關鍵字2]
   ```
   命中其他專案的文件時，以 `read_file` 讀取原檔；套用前必須先在計畫裡列出「**相同前提／環境差異／需調整處**」，禁止直接照抄。
   *(專案註冊表位於 `~/.agents/projects.json`，格式為 `{ "專案名": ["路徑1", "路徑2"] }`，每台電腦的路徑候選都列在同一陣列；新專案建立 `knowledge-base/` 時，請一併將專案名與本機路徑加入。)*

---

## 2. 雙目錄嚴格邊界（根除重複與垃圾桶）

| 目錄 | 唯一職責 | 單檔上限 | 嚴禁事項 |
| :--- | :--- | :--- | :--- |
| **`knowledge-base/*.md`** | **專案技術手冊與排障指南**（按子系統／領域歸檔） | **≤ 30 KB** | 嚴禁修一個小 Bug 就開一篇新 `.md` |
| **`experience/skill-<id>.md`** | **純「技能操作守則（Playbook）」**，僅收錄真實存在技能 ID 的跨任務方法論 | **≤ 10 KB** | **嚴禁**把單一功能的業務修 Bug 流水帳塞進 `experience/`（尤其禁止污染 `skill-ponytail.md`、`skill-diagnosing-bugs.md`） |
| **`knowledge-base/_archive/`** | 封存已完工的一次性計畫書（`*-plan.md`）與歷史遷移紀錄 | — | 自動排除於主 `_index.json` 外，不干擾日常檢索 |

---

## 3. 寫前必查、優先覆寫（Update-First）

### 觸發時機
- 任務明顯完成且沉澱出「下次能幫使用者省時間、防踩坑」的具體經驗，或使用者表達滿意時。
- 主動一句話總結精華並詢問：「這次我們解決了 [問題]，是否要更新記錄到專案知識庫中？」

### 判斷準則
- **應該記**：可重用的架構流程與參數門檻、高成本錯誤的真實根因與修法、環境依賴／Port／編碼陷阱、使用者明確偏好與設計基準。
- **不應記**：一次性問答、純概念科普、無可驗證事實的猜測、已被新版本淘汰的舊做法。

### 寫入鐵律（必經步驟）
1. **寫前必讀輕量 `_index.json`**：先確認對應領域手冊是否已存在。
2. **優先原地更新與覆寫**：若領域手冊已存在，**原地更新該檔，並直接刪除／覆寫已經失效或被取代的舊作法**，避免新舊結論並存自相矛盾。
3. **只有真正全新的獨立子系統**才新增領域檔（檔名採小寫 kebab-case，例 `cloudflare-d1-search.md`）。

---

## 4. 統一 YAML Frontmatter 格式

所有有效 `.md` 檔頂部**必須**包含標準 YAML Frontmatter：

```yaml
# knowledge-base/*.md 必填欄位
---
title: 簡明領域標題
domain: subsystem-domain
updated: YYYY-MM-DD
summary: 一句話描述涵蓋情境與核心規範。
keywords: [keyword1, keyword2, keyword3]
status: active
---
```

```yaml
# experience/skill-<id>.md 必填欄位
---
title: 技能名稱與操作守則標題
skillId: skill-id
aliases: [optional-alias]
updated: YYYY-MM-DD
summary: 一句話描述使用該技能的跨任務方法論與避坑重點。
keywords: [skill-id, keyword1, keyword2]
status: active
---
```

*(若要將舊文件標記封存但暫留原位，可設 `status: archived` 或移入 `knowledge-base/_archive/`。)*

---

## 5. 內建索引產生器與零警告守門

**嚴禁 AI 臨場手寫腳本或把全文塞進 `_index.json`，亦嚴禁手動編輯 JSON。**
新增或修改任何 `.md` 後，必須立刻執行專案既有的 `npm run check:kb`，或直接執行本技能內建的零依賴標準腳本（支援任何前端／Python／多語言專案）：

```bash
# 重建當前工作目錄的 knowledge-base/_index.json 與 experience/_index.json
node "<skill-dir>/scripts/update-indexes.mjs"

# 嚴格檢查（0 警告才回傳 exit code 0；可加上 --root <專案路徑> 指定目標）
node "<skill-dir>/scripts/update-indexes.mjs" --check
```

守門員會自動檢查：是否缺少 Frontmatter 或必填欄位、是否超過 30 KB / 10 KB 單檔上限、以及 `experience/` 是否出現非真實技能 ID 的違規檔名。確認 **0 警告** 後任務才算完成。

---

## 6. 舊知識庫整併流程（Legacy Cleanup SOP）

當使用者要求「整理舊知識庫」、「套用新版 auto-skill 清理專案筆記」時，嚴禁憑檔名猜測或一次盲刪，必須依序執行以下 6 步（分階段建立繁體中文 Git Commit）：

1. **現況盤點與防斷鏈掃描**：
   - 先跑 `node "<skill-dir>/scripts/update-indexes.mjs" --check` 盤點現有檔數、體積、缺 Frontmatter 與違規 `experience/` 檔名。
   - 執行 `git grep -n -E "(knowledge-base/|experience/)" -- ":(exclude)knowledge-base/*" ":(exclude)experience/*"` 列出所有被規則、腳本或技能硬引用的路徑（硬引用檔原則上保留原路徑，若改名須同步更新引用處）。
2. **提出整併對照表給使用者拍板**：
   - 明確列出：哪些過時計畫（`*-plan.md`）與一次性遷移紀錄移入 `knowledge-base/_archive/`（或刪除）、哪些 `experience/` 保留為純技能守則、其餘業務筆記如何按領域收斂進 `knowledge-base/`。
3. **升級專案基礎設施（Phase 1）**：
   - 若專案有舊版「塞入全文」的重複索引腳本（`.js`/`.ps1`/`.py`），清理冗餘腳本並改採本技能的輕量索引與搜尋方案（註冊 `update:kb` / `check:kb` / `search:kb`），同時將雙目錄邊界與 Update-First 規範補入專案 `.agents/AGENTS.md`（或 `AGENTS.md`）。
4. **精煉技能守則與架構總覽（Phase 2）**：
   - 將膨脹的通用技能檔（如 `skill-ponytail.md`、`skill-diagnosing-bugs.md`）抽回純方法論守則（**≤ 10 KB**），確認業務案例已妥善歸入 `knowledge-base/`。
   - 若有超過 30 KB 的總覽文件（如 `system-architecture.md`），先完整備份至 `knowledge-base/_archive/` 再瘦身為高密度總覽（**≤ 30 KB**）並以連結指向各領域手冊。
5. **實讀與按領域整併（Phase 3，最高紅線）**：
   - **禁止憑檔名憑空撰寫合併內容**：合併前必須實際讀取每一份來源檔，淘汰已失效舊作法，**完整保留現行仍有效的參數、門檻、正則、錯誤碼、指令與關鍵檔案路徑**。
   - 確認目標檔皆 ≤ 30 KB 並補齊標準 YAML Frontmatter 後，才刪除已被吸收的零散來源檔（確保 100% 檔案追蹤零遺漏）。
6. **零警告驗證與交差（Phase 4）**：
   - 執行 `update-indexes.mjs --check`（必為 **exit code 0、0 警告**）、`search-kb.mjs` 關鍵字實測、全專案硬引用檢查（**0 斷鏈**）與專案原建置／型別檢查（如 `tsc --noEmit`）確認無影響。
