# Barista Recipe Book

Static recipe site for a coffee shop. Hot/iced filters, search, ingredient tables,
step-by-step instructions, and an admin panel that saves by committing
`data/recipes.json` to this repo.

## Files
- `index.html`, `style.css`, `app.js` – the site
- `data/recipes.json` – all recipes (you can also edit this file by hand)

## Setup
1. Edit `CFG` at the top of `app.js` (shop name, GitHub username, repo name).
2. Push to GitHub, then Settings → Pages → Deploy from branch → `main` / root.
3. Your link: `https://YOUR-USERNAME.github.io/barista-recipes/`

## Admin
1. GitHub → Settings → Developer settings → Fine-grained tokens → Generate.
   Repository access: only this repo. Permission: Contents → Read and write.
2. Open the site → footer "Admin login" → paste the token.
3. Add/edit/delete. Changes appear for everyone after Pages redeploys (about a minute).
The token lives only in that browser tab (sessionStorage). Never commit it.

Local preview: `python3 -m http.server` then open http://localhost:8000
