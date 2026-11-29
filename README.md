# my-agent-skills

跨專案、跨裝置共用的 Agent Skills 個人倉庫。

## 安裝與同步

在任意開發機執行以下指令即可安裝或更新至最新版本：

```bash
npx -y skills add Tortoisepig/my-agent-skills -g -s auto-skill -y
```

## 收錄技能

### `auto-skill`（輕量治理版知識庫與經驗系統）
針對跨專案、多子系統長期開發設計，解決傳統全文索引膨脹與重複流水帳問題：
- **雙目錄嚴格邊界**：`knowledge-base/`（領域技術手冊，≤ 30 KB）與 `experience/`（純技能操作守則 `skill-<id>.md`，≤ 10 KB）徹底分離；過時計畫封存於 `knowledge-base/_archive/`。
- **Write-Before-Check & Update-First**：寫前必先讀輕量 `_index.json`，同領域存在則原地覆寫淘汰舊作法。
- **統一 YAML Frontmatter 與 v2 輕量目錄**：自動抽取 `title`、`domain`/`skillId`、`updated`、`summary`、`keywords`、`sections`（H2 大綱）與 `kb`。
- **內建零依賴 Node.js 工具**（`.mjs`，無需 `package.json` 或外部套件即可在任何專案執行）：
  - `skills/auto-skill/scripts/update-indexes.mjs`（支援 `--root <dir>` 與 `--check` 守門員）
  - `skills/auto-skill/scripts/search-kb.mjs`（支援 `--root <dir>` 加權本機檢索）
