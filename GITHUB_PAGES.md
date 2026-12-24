# Hosting myG on GitHub Pages

myG is ready to deploy directly to **GitHub Pages** with no extra path tweaking required:
- Built assets use relative paths (`./`) by default, so both `https://<username>.github.io/<repo>/` and custom domains work out of the box.
- Both backdrop images are bundled directly by Vite instead of using root-relative `/src/assets/...` paths.
- Production builds automatically include `.nojekyll` and a `404.html` SPA fallback in `dist/`.
- `.github/workflows/deploy-pages.yml` builds and publishes on every push to `main` using Node.js 24 (matching `.nvmrc` and `package.json`).

## 1. Enable GitHub Pages
1. Push this repository to GitHub (with `main` as your default branch, or update the branch name in `.github/workflows/deploy-pages.yml`).
2. Open your repository **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Push a commit (or run **Actions → Deploy myG to GitHub Pages → Run workflow**).

## 2. Authorize Your Domain in Firebase
Sign-in (especially Google Sign-In) will fail until your GitHub Pages hostname is allowed:
1. Open **Firebase Console → Authentication → Settings → Authorized domains** for project `gen-lang-client-0038247229`.
2. Add your Pages domain (e.g., `<username>.github.io`, or your custom domain such as `account.madebyg.net`).
3. Ensure both **Google** and **Email/Password** sign-in providers stay enabled.
4. Keep Firestore rules deployed to database `ai-studio-8830e248-3bdd-44a8-8826-bafd78f2a489` (never overwrite with `(default)`).

## 3. Optional: Connect Music Account Automation Backend
GitHub Pages only hosts static files, so the server-side Express routes in `server.ts` cannot run on GitHub Pages directly.
- Without a backend, all Firebase-backed features (accounts, approvals, Plus gating, Access Cards, Legacy GNet records, saved `private/musicAuth`, preferences, family, privacy) work normally, and automated Music login provisioning shows a clear notice instead of failing with a broken HTML response.
- tunesbyG calls `https://music.lunalabmedia.dpdns.org` directly from GitHub Pages, so keep CORS `GET` access enabled on that server.
- To enable automated Music login verification and provisioning from GitHub Pages:
  1. Deploy `server.ts` separately (for example on Cloud Run, Railway, Render, or Fly.io) with these environment variables:
     - `NAVIDROME_URL` (e.g. `https://music.lunalabmedia.dpdns.org`)
     - `NAVIDROME_ADMIN_USER`
     - `NAVIDROME_ADMIN_PASS`
     - `ALLOWED_ORIGINS` (e.g. `https://<username>.github.io` or `https://account.madebyg.net`, comma-separated if multiple)
  2. In your GitHub repo **Settings → Secrets and variables → Actions → Variables**, add:
     - `VITE_API_BASE_URL` = your backend URL (e.g. `https://api.example.com`)
  3. Re-run the GitHub Pages workflow.

## Optional: Override Base Path
If you need a fixed base path instead of `./`, set the repository Actions variable `VITE_BASE_PATH` (for example `/my-repo/` or `/`).
