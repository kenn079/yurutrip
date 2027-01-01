# 露營旅記 △ — 多行程旅遊與旅伴分帳 App

完整延續 `sample/` 搖曳露營△風格（奶油點點底、Zen Maru Gothic 圓體、橘藍配色、三角形時間軸、微傾登機證航班卡），並升級為：

- **多行程管理＋記憶目前行程**：打開網站直接進入上次停留的行程與天數，不用每次先點行程清單；點頂部標題即可拉出抽屜切換、新增、複製、匯入/匯出或刪除行程。
- **旅伴共用與分帳結算**：支援多人平分、自訂分攤金額、外幣自動換算台幣，結算頁自動算出**最少轉帳次數方案**，一鍵複製到 LINE 或標記已結清。
- **Google 登入、加好友與即時同步**：內建 Firebase Auth + Cloud Firestore 同步層（含好友代碼、Email 邀請與行程邀請碼連結）；未登入時會自動以**本機儲存模式**運行，打開就能直接使用。若要完全停用 Firebase，可在 `.env` 設定 `VITE_FIREBASE_DISABLED=true`。
- **React + Tailwind + Framer Motion + Offline PWA**：內建 Service Worker 離線快取靜態資源，手機可透過「加入主畫面」獲得接近原生 App 的體驗。

> `sample/` 目錄維持原樣作為設計參考，未做任何修改。

---

## 本機開發

```bash
npm install
npm run dev
```

執行測試與打包：

```bash
npm test
npm run build
```

---

## 啟用 Google 登入、加好友與跨手機即時同步（Firebase 免費方案）

1. 前往 [Firebase Console](https://console.firebase.google.com/) 建立免費專案。
2. 啟用 **Authentication → Sign-in method → Google**。
3. 啟用 **Firestore Database**，並將本專案根目錄的 `firestore.rules` 內容貼到規則頁面後發布（包含 `users`、`friendRequests`、`tripInvites` 與 `trips` 安全性規則，避免跨帳號讀取或覆寫）。
4. 在「專案設定」新增一個 Web App，複製設定值。
5. 將 `.env.example` 複製成 `.env` 並填入以下環境變數（未設定時將自動以純本機模式運行，原始碼不再內建硬編碼金鑰）：
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_FIREBASE_MEASUREMENT_ID`（選用）
   - `VITE_FIREBASE_APP_CHECK_SITE_KEY`（選用，填入 reCAPTCHA Enterprise Site Key 以啟用 Firebase App Check 防護）
   - 若要純本機運行、關閉雲端登入按鈕連線，可設定 `VITE_FIREBASE_DISABLED=true`
6. 重新執行 `npm run dev` 或重新部署，點擊標題下方 **設定（齒輪）** 即可登入 Google，並於底部 **旅伴** 分頁複製好友代碼加好友或分享邀請連結！

---

## 免費部署上網（GitHub Pages / Vercel / Firebase Hosting）

- **GitHub Pages**：專案的 `.github/workflows/deploy.yml` 已設定從 Repository Secrets 注入上述 `VITE_FIREBASE_*` 變數（包含選用的 `VITE_FIREBASE_APP_CHECK_SITE_KEY`），請至 **Settings → Secrets and variables → Actions** 新增對應 Secrets 後推送至 `main`。
- **Vercel**：將專案推上 GitHub 後匯入 Vercel（Build command: `npm run build`、Output directory: `dist`），若有用 Firebase 記得在 Environment Variables 補上 `.env` 的變數。部署後把網域加入 Firebase Auth 的「Authorized domains」即可。
- **Firebase Hosting**：執行 `npm run build` 後部署 `dist/` 目錄。
