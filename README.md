# Master of Command Unit Viewer

A React and FastAPI application for selecting a unit, equipping items, and comparing calculated stats.

## Project layout

- `AppFrontend/` contains the React/Vite application.
- `AppBackend/` contains the FastAPI service and the JSON catalog in `AppBackend/Data/`.

## Deploying

The frontend is published with GitHub Pages. The FastAPI catalog API is hosted separately on Render; GitHub Pages cannot run the Python backend.

1. Push this repository to GitHub using the `main` branch.
2. In Render, create a Blueprint from the repository. Render reads `render.yaml` and creates the free FastAPI service.
3. In the Render service's environment settings, set `FRONTEND_ORIGIN` to the GitHub Pages origin, such as `https://OWNER.github.io` (no repository path or trailing slash).
4. Copy the Render service URL, such as `https://SERVICE.onrender.com`.
5. In GitHub, open **Settings → Secrets and variables → Actions → Variables** and create `VITE_API_BASE_URL` with the Render service URL (no trailing slash).
6. In GitHub, open **Settings → Pages** and set the source to **GitHub Actions**. Push to `main` or run the workflow manually to publish.

The workflow builds the frontend with the correct repository subpath for project Pages sites. The Pages site and API are public, including the catalog data. Render's free service can sleep while idle, so the first API request after inactivity may take about a minute.

## Run locally

Start the backend from `AppBackend/`:

```powershell
.\venv_backend\Scripts\python.exe -m uvicorn main:app --reload
```

Start the frontend from `AppFrontend/`:

```powershell
npm run dev
```
