# AgriScan 3D — Frontend

AgriScan 3D is a web app for a virtual drone crop survey with AI leaf analysis.
The frontend shows a 3D farm, a virtual drone, a leaf image scanner, and scan results.
It sends scan images to a separate FastAPI backend. Signed-in users also get saved prediction history and field analytics.

This repository is the **frontend**. The backend is a separate repository:

- Frontend repo: <https://github.com/Rabiabbasi66/Agriscan-3D-frontend>
- Backend repo: <https://github.com/Rabiabbasi66/agriscan-backend>
- Live app: <https://agriscan-3d.vercel.app/>
- Live backend: <https://rabiabbasi66--agriscan-api-fastapi-app.us-east.modal.run>

In the local workspace, `D:\AgriScan 3D\backend` is the backend repo. It is not tracked by this repo.

## Features

### 3D farm and virtual drone

- 3D farm scene rendered with Three.js `WebGLRenderer`.
- Low-poly GLB models for the drone, corn, leaf, and tomato in `public/models/`.
  The scene uses simple built-in shapes until a model loads, and keeps them if a model fails to load.
- Virtual drone with four flight patterns in `src/three/dronePath.js`:
  `lissajous` (default), `grid`, `spiral`, and `crosshatch`.
- Mission Control panel sets altitude (5–30 m), speed (1–12 m/s), capture interval (1–15 s), and pattern (`grid`, `spiral`, `crosshatch`).
- Pause and resume for the drone mission.
- HUD shows live scene state: scanning status, altitude, and mission progress.
- Drag to rotate, scroll or pinch to zoom.
- Weak-GPU handling reduces render load on detected low-power GPUs.
- Loading screen waits for the GLB models and the scene, with a timeout fallback.
- Error boundaries keep the rest of the page working if the 3D view fails.

### AI scan

- Upload a leaf photo by click, drag and drop, `Ctrl+V` paste, or the camera input on mobile or webcam.
- Three local sample leaf photos in `public/samples/`.
- Images larger than 1280 px on the long edge are downscaled in the browser before upload.
- Sends the image as `multipart/form-data` to `POST {VITE_API_BASE_URL}/api/v1/predict`.
- Waits up to 90 s per attempt and retries once when the server is waking up.
- Shows a scan report with:
  - crop and disease or healthy result
  - confidence bar and threshold
  - confidence level and user tip when the backend returns them
  - top 3 class scores
  - model name, class index, inference time
  - prediction ID and database save status
  - leaf validation status from the plant gate
  - disease reference text from the backend
- If the model abstains or rejects the image, the UI shows a clear message and does not invent a result.
- A small greenness heatmap is drawn from the selected image (`GreennessHeatmap.jsx`).

### Scan results in 3D

- Each AI detection becomes a 3D marker in the farm.
- Marker positions come from a virtual downward-looking (nadir) camera model at the drone position.
  They are a virtual projection, not GPS positions.
- Clicking a report item or a 3D marker highlights the match.
- When no AI result is shown, four demo disease zones are visible in the 3D farm.

### Accounts and saved data

- Register, login, and logout through the backend JWT endpoints.
- Access and refresh tokens are stored in `sessionStorage` for the current tab only.
- On a `401`, the API client refreshes the token once and retries the request.
- The session is checked with `/api/v1/auth/me` every 60 s while signed in.
- Prediction history for signed-in users: newest first, 5 items per page, with expandable details.
- Field analytics for signed-in users: totals, healthy and diseased counts, top classes, and latest scan, computed from saved predictions and the current session scans.
- Field intelligence cards show saved-history numbers when signed in; demo values are marked "Demo".
- Light and dark theme toggle, saved in `localStorage`.
- Responsive layout and navigation.
- Supported crops and diseases list for the model's 38 PlantVillage classes.

### Disease Advisor chat

- `ChatAdvisor.jsx` chat panel (`#disease-advisor`) answers questions from a curated knowledge base through `POST /api/v1/chat`.
- "Ask about this result" on a scan report attaches that saved scan (`prediction_id`) so answers know the crop, label and confidence.
- English and Urdu (`اردو`) answer languages with an `English | اردو` switch; Urdu mode uses RTL layout, all UI strings in Urdu, and the Noto Naskh Arabic font (`advisorI18n.js`). The choice is remembered in `localStorage`.
- Messages list with typing indicator, sources under each answer (URL-less entries like "AgriScan app guide" render as plain text), input limit matching `CHAT_MAX_MESSAGE_CHARS`, last 6 turns sent as history.
- Friendly states for 401 (log in again), 429 (rate limit), 503 (advisor busy) and network errors with retry.
- The advisor gives first opinions from a knowledge base, never pesticide doses, and says so when relevant.

## Tech stack

Versions below are the installed versions in this checkout.

| Part | Technology |
| --- | --- |
| UI | React 18.3.1, React DOM 18.3.1 |
| Build tool | Vite 8.4.6, `@vitejs/plugin-react` 6.4.0 |
| 3D | Three.js 0.160.1 |
| Styling | Tailwind CSS 3.4.19, PostCSS 8.5.35, Autoprefixer 10.5.4 |
| Animation | Framer Motion 14.14.0, GSAP 3.15.1 |
| Fonts | Fontsource packages 5.3.x (DM Sans, Rajdhani, JetBrains Mono, Noto Naskh Arabic) |
| Language | JavaScript (ES modules) |
| Tests | Node.js built-in test runner (`node --test`) |
| Runtime | Node.js 20.19+ or 22.12+ (Vite 8 requirement). Checked here with Node 24.19.0 and npm 11.17.0. |
| Hosting | Vercel |

## Folder structure

```text
Agriscan-3D-frontend/
├── .env.example                 # environment template (placeholders only)
├── .github/workflows/ci.yml     # secret scan, tests, build
├── index.html
├── package.json
├── vite.config.js               # dev host 127.0.0.1, port 3000
├── vercel.json                  # cache and security headers
├── tailwind.config.js
├── postcss.config.js
├── public/
│   ├── favicon.svg
│   ├── models/                  # corn.glb, drone.glb, leaf.glb, tomato.glb
│   └── samples/                 # leaf-blight.jpg, leaf-spots.jpg, leaf-tomato.jpg
├── src/
│   ├── App.jsx                  # page sections, scan and mission state
│   ├── main.jsx                 # React entry, fonts, ThemeProvider
│   ├── index.css
│   ├── components/
│   │   ├── AlertFeed.jsx        # simulated demo alert feed
│   │   ├── AuthPanel.jsx        # login, register, logout
│   │   ├── ChatAdvisor.jsx      # Disease Advisor chat (EN/UR, RTL, sources)
│   │   ├── advisorI18n.js       # advisor UI strings, EN + Urdu
│   │   ├── ErrorBoundary.jsx
│   │   ├── FarmViewer3D.jsx     # 3D host and HUD
│   │   ├── FieldAnalytics.jsx   # saved-history and session analytics
│   │   ├── FieldHealthMap.jsx   # simulated 2D health map
│   │   ├── GreennessHeatmap.jsx # heatmap for the selected image
│   │   ├── ImageScanner.jsx     # upload, scan, report, disease reference
│   │   ├── LoadingScreen.jsx
│   │   ├── Minimap.jsx          # simulated mission minimap
│   │   ├── Navbar.jsx
│   │   ├── PredictionHistory.jsx
│   │   ├── ScanDashboard.jsx    # mission controls and demo progress panel
│   │   ├── StatsCards.jsx
│   │   ├── SupportedCrops.jsx
│   │   └── TeamSection.jsx
│   ├── context/
│   │   ├── AuthContext.jsx      # session restore, login, logout
│   │   └── ThemeContext.jsx     # light and dark theme
│   ├── services/
│   │   └── api.js               # API client, token refresh, response normalization
│   └── three/
│       ├── FarmSceneController.js
│       ├── aiMarkers.js
│       ├── config.js            # field, zone, drone, and GPU constants
│       ├── drone.js
│       ├── droneCamera.js
│       ├── dronePath.js
│       ├── modelLoader.js
│       └── scene.js
└── tests/
    ├── api.test.mjs             # API client and token tests
    ├── chat.test.mjs            # Disease Advisor chat tests
    ├── chatLang.test.mjs        # advisor language switch tests
    └── three.test.mjs           # 3D helper tests
```

## Setup and run on Windows

### Prerequisites

- Node.js 20.19+ or 22.12+
- npm
- Git
- A browser with WebGL
- The backend running locally, or a live backend URL

### Steps

Run these commands in PowerShell:

```powershell
git clone https://github.com/Rabiabbasi66/Agriscan-3D-frontend.git
cd Agriscan-3D-frontend
npm ci
Copy-Item .env.example .env.local
notepad .env.local
npm run dev
```

Set this line in `.env.local` for local development:

```dotenv
VITE_API_BASE_URL=http://localhost:8000
```

Open <http://127.0.0.1:3000>.
The dev server listens on `127.0.0.1` only. It does not accept connections from other devices.

If the backend is running locally, start it first and set the same backend URL in the backend CORS settings (`ALLOWED_ORIGINS`).
See the backend README for backend setup: <https://github.com/Rabiabbasi66/agriscan-backend>.

## Environment variables

Copy `.env.example` to `.env.local` and change values there. Do not commit `.env.local`.

| Variable | Purpose | Default |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Base URL of the FastAPI backend, used for auth, predict, history, and analytics. Do not include `/api/v1` at the end. | In development, unset or invalid values fall back to `http://localhost:8000`. In a production build, the build fails if it is missing or does not start with `http://` or `https://`. |

Rules:

- Vite bakes `VITE_*` values into the browser bundle at build time. Restart the dev server or redeploy after a change.
- Never put secrets in a `VITE_*` variable. Anything with that prefix is public.
- The frontend has no API key or hardcoded token.

## Tests and build

Run from the project folder:

```powershell
npm test
npm run build
npm run preview
```

- `npm test` runs `node --test` over `tests/api.test.mjs`, `tests/chat.test.mjs`, `tests/chatLang.test.mjs` and `tests/three.test.mjs` (39 tests).
  The tests use a mock `fetch` and do not call a real backend.
- `npm run build` makes a production build in `dist/`.
  A production build needs `VITE_API_BASE_URL`. For a local build in PowerShell:

  ```powershell
  $env:VITE_API_BASE_URL = "http://localhost:8000"
  npm run build
  ```

- `npm run preview` serves the built `dist/` folder locally.

The manual check is: open the app, load an image or sample, run a scan, check the report and 3D marker, then sign in and check history and analytics.

## Deploy

The live frontend is on Vercel: <https://agriscan-3d.vercel.app/>.

Vercel settings for this repo:

- Framework: Vite
- Build command: `npm run build`
- Output folder: `dist`
- Environment variable: `VITE_API_BASE_URL` set to the live backend URL, for example `https://<your-backend-host>`

Steps:

1. Connect the `Rabiabbasi66/Agriscan-3D-frontend` repo to Vercel.
2. Add `VITE_API_BASE_URL` in Vercel environment variables.
3. Redeploy after any change to `VITE_API_BASE_URL`, because Vite inlines it at build time.
4. Add the live frontend origin to the backend `ALLOWED_ORIGINS` setting.

`vercel.json` adds cache headers for `/assets/`, `/models/`, and `/samples/`, and security headers for all routes.

CI: `.github/workflows/ci.yml` runs on pushes to `master` or `main` and on pull requests.
It scans tracked files for secrets, installs with `npm ci`, runs `npm test`, and runs `npm run build` with a placeholder API URL.
There is no deploy job in the CI workflow.

## Known limitations

- **Backend needed for scans and accounts.** If the backend is down or blocked, scans fail with a visible error. The app does not use a second model or fake results.
- **Cold starts.** The live backend scales to zero. The first request can be slow, and the frontend retries once.
- **WebGL only.** The 3D view needs WebGL. Weak GPUs get reduced quality to keep the frame rate usable.
- **Classifier only.** The model returns one top class and confidence, not bounding boxes. 3D markers show a virtual drone camera projection, not exact lesion positions or GPS coordinates.
- **Virtual drone.** The drone is a browser simulation. It does not control real hardware.
- **Training scope.** The model covers 38 PlantVillage classes. Field accuracy is not measured. Photos with clutter, many leaves, or poor light can give lower confidence.
- **Demo and simulated parts.**
  - Field health map (`FieldHealthMap.jsx`) is a simulated 2D map.
  - Alert feed (`AlertFeed.jsx`) is a simulated demo feed and is not linked to AI scans.
  - Minimap (`Minimap.jsx`) is a simulated mission map.
  - Detection breakdown in `ScanDashboard.jsx` is demo data.
  - Signed-out dashboard cards show demo values marked "Demo".
- **Session storage.** Tokens last for the tab session. Closing the tab signs the user out.
- **History and analytics need MongoDB.** The backend saves signed-in scans only when its database is reachable. If saving fails, the scan result still shows but history does not include it.
- **No browser end-to-end tests.** The test suite covers the API client and 3D helpers with Node. It does not click through the UI in a browser.
