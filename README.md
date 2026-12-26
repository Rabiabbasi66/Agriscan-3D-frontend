# AgriScan 3D

**AgriScan 3D: WebGL-Based Drone Crop Mapping with AI-Powered Disease Detection**

A full-stack Final Year Project that combines an interactive 3D farm visualization, a virtual drone survey workflow, and YOLOv8-powered crop disease detection into a single web application — so that a farmer or agronomist can upload a crop image, get an AI disease verdict in seconds, and see the result mapped onto the 3D field alongside the drone that "captured" it.

This repository is the **frontend**. The complete system is:

**React Frontend → FastAPI Backend → YOLOv8 AI Detection → MongoDB Persistence**

![React](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646cff?logo=vite&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.160-000000?logo=threedotjs&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-38bdf8?logo=tailwindcss&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11-3776ab?logo=python&logoColor=white)
![YOLOv8](https://img.shields.io/badge/YOLOv8-Ultralytics-ffcc00)
![MongoDB](https://img.shields.io/badge/MongoDB-Motor%20%2F%20Atlas-47a248?logo=mongodb&logoColor=white)
![Vercel](https://img.shields.io/badge/Deployed-Vercel-000000?logo=vercel&logoColor=white)

---

## 🌐 Live Demo

**[▶ Open AgriScan 3D — https://agriscan-3d.vercel.app](https://agriscan-3d.vercel.app/)**

The live deployment runs the complete anonymous scan flow: 3D farm, virtual drone, and real YOLOv8 classification.

---

## 📖 Overview

Crop diseases are one of the largest recurring threats to agricultural yield, and smallholders typically notice an infection only after it has already spread. AgriScan 3D approaches this problem the way a modern precision-agriculture drone survey would:

1. A **virtual drone** patrols a 3D farm rendered in the browser, modelling the flight and capture phase of a real crop survey.
2. The user uploads (or selects) a **crop image** — the photo a survey drone would capture.
3. A **YOLOv8 classification model** analyses the image and returns the detected disease, the crop, and a confidence score.
4. The result is displayed in a **scan report**, linked to the user's **prediction history**, and projected into the **3D farm** as a disease marker at the location the drone's camera was covering.
5. For signed-in users, every authenticated scan is **persisted to MongoDB** via the FastAPI backend, powering user-private prediction history and field analytics.

The **frontend** (this repository) owns the entire user experience: the 3D/WebGL farm scene, the virtual drone, the image scanner, the scan report, authentication UI, prediction history, and field analytics. The **backend** (separate repository) owns the FastAPI REST API, JWT authentication, YOLOv8 inference, and MongoDB persistence.

---

## ✨ Key Features

### 3D Farm & Virtual Drone
- Interactive 3D farm environment rendered with **Three.js** — ground plane, crop field, lighting, and an orbiting cinematic camera.
- **Virtual drone** with animated rotors and a downward spotlight, flying one of four survey patterns — **Lissajous patrol, grid (boustrophedon), spiral, or crosshatch** — selectable live from the UI.
- **Pause / resume** and **speed control** for the drone patrol, driven from the UI without rebuilding the scene.
- **HUD overlay** showing live mission telemetry derived from real scene state: scanning status, live altitude, and loop progress.
- **WEBGL renderer badge** — the 3D scene renders through Three.js `WebGLRenderer` and the HUD badge reflects that honestly.
- Fully responsive canvas with debounced resize handling and complete GPU resource disposal on unmount.

### AI Disease Detection
- **Image upload → AI prediction** workflow with an in-browser scanning animation.
- Real **YOLOv8n-cls** inference through the FastAPI backend — anonymous scans run the model without persisting; signed-in scans are persisted to MongoDB.
- Per-detection **class label and confidence**, with a derived severity tier (healthy / low / medium / high).
- **HEALTHY vs DISEASED** status derived from the actual prediction data — failed scans never fabricate a result.
- Scan report shows detection count, average confidence, and inference time when available.

### AI ↔ 3D Integration
- Every AI detection becomes a **3D disease marker** in the farm scene.
- Markers are placed by **un-projecting the detection through the drone's nadir (downward-looking) pinhole camera** at the moment of capture — deterministic and consistent with the flight path — with a deterministic survey-grid fallback.
- **Marker lifecycle**: each new scan cleanly replaces the previous AI markers; failed/empty scans clear them and fall back to the demo disease zones. Old geometry and materials are disposed on every rebuild.
- **Click-to-inspect**: selecting a detection in the scan report highlights its 3D marker, and clicking a marker in the scene opens an info panel with the real label, confidence, and mapped position (explicitly labelled as a virtual, non-GPS projection).
- Four **demo disease zones** ship as the fallback visualization when no AI result is present.

### Authentication & Persistence
- **Register / login / logout** via the FastAPI JWT endpoints, with session restore per browser tab (token held in `sessionStorage`, never hardcoded or committed).
- **Prediction History**: paginated, newest-first list of the signed-in user's saved scans with HEALTHY/DISEASED status and expandable details.
- **Field Analytics**: totals, healthy/diseased counts, class distribution, and latest-scan info — computed only from the user's own persisted predictions and the current session. No polling, no fake numbers.
- **User isolation is enforced server-side**: history and analytics are scoped to the verified JWT identity; anonymous scanning remains available and does not write to any user's data.

---

## 🏗️ System Architecture

```mermaid
flowchart TB
    subgraph CLIENT["Browser — Frontend (this repo, Vercel)"]
        UI["React UI<br/>ImageScanner · Scan Report · History · Analytics"]
        SCENE["Three.js Scene<br/>FarmSceneController · Drone · AI Markers"]
    end

    subgraph API["FastAPI Backend (agriscan-backend repo)"]
        ROUTERS["REST API /api/v1<br/>auth · predict · predictions"]
        PRED["DiseasePredictor<br/>YOLOv8n-cls + DomainGuard<br/>models/best.pt"]
    end

    DB[("MongoDB<br/>predictions")]

    UI -- "image (multipart) + JWT" --> ROUTERS
    ROUTERS --> PRED
    ROUTERS -- "persist prediction" --> DB
    ROUTERS -- "history (owner-scoped)" --> DB
    UI -- "normalizePrediction()" --> SCENE
    ROUTERS -- "disease + confidence + id" --> UI
```

**Layer responsibilities**

| Layer | Responsibility |
| --- | --- |
| React UI | Uploads the image, renders the scan report, history, analytics, and auth controls. All inference goes through the FastAPI backend — there is no second classifier. |
| Three.js scene | Owns the 3D farm, virtual drone, and AI markers; receives normalized detections through `FarmSceneController.setAiMarkers()`. |
| FastAPI backend | JWT auth, inference (`/api/v1/predict`, anonymous or authenticated), owner-scoped history (`/api/v1/predictions`), and analytics data. |
| DiseasePredictor | Loads `models/best.pt` (YOLOv8n-cls, 38 classes) plus the DomainGuard plant-image gate; runs TTA + multi-crop inference on CPU. |
| MongoDB | Stores every persisted prediction with its user attribution, class result, confidence, and timestamps. |

---

## 🔄 How AgriScan 3D Works

1. **The user opens the app** — the 3D farm loads with the virtual drone patrolling and the four demo disease zones visible as the fallback visualization.
2. **The user starts a scan** from the Image Scanner section and provides a crop image.
3. **The frontend sends the image** as `multipart/form-data` to `POST {VITE_API_BASE_URL}/api/v1/predict`:
   - **Signed in** → with the JWT. The backend runs inference, **persists the prediction to MongoDB** under the authenticated user, and returns the result.
   - **Anonymous** → the same endpoint without a token; inference still runs, but the scan is not persisted (`saved_to_db: false`).
4. **The AI result returns** — disease/class label, confidence, inference time, and (for persisted scans) the prediction ID and database status.
5. **The frontend normalizes the response** (`normalizePrediction()`) into a uniform detection list, whatever the source.
6. **React state updates**: the scan report renders the real detections, prediction history and field analytics refresh as soon as the scan completes, and the normalized detections flow into `FarmViewer3D` as props.
7. **The 3D scene updates**: `FarmSceneController.setAiMarkers()` replaces the previous AI markers with markers for the new detections, projected through the drone's capture-time camera.
8. **Interaction**: the user can click a report row or a 3D marker to cross-highlight, inspect label/confidence/position, and (when signed in) revisit the scan later from Prediction History.

---

## 🧠 AI Model

| Property | Value |
| --- | --- |
| Model | **YOLOv8n-cls** (Ultralytics classification model, fine-tuned) |
| Framework | Ultralytics `8.4.254` on PyTorch (CPU inference in the backend container) |
| Weights | `models/best.pt` in the backend repository (~2.9 MB) |
| Task | **Single-image classification** — top-1 class + probability |
| Classes | **38 crop/disease classes** from the PlantVillage label space (e.g. `Tomato___Early_blight`, `Corn_(maize)___healthy`) |
| Training | `train_model.py` in the backend repo; dataset scripts pull the PlantVillage dataset |
| Validation | **Field accuracy is not measured.** Earlier validation-split figures are not field accuracy, and the local validation folder (11,372 files) includes 496 PlantDoc field images added for a planned retrain; stored evaluation evidence is incomplete. Treat all validation numbers as provisional until a clean, reproducible evaluation is run. See [`FIELD_TESTING_PLAN.md`](FIELD_TESTING_PLAN.md) for the field evaluation protocol and measurable criteria. |
| Output fields | `detected`, `disease`, `crop`, `confidence` (0–100), `is_healthy`, `class_name`, `class_index`, `top_k`, `confidence_level`, `confidence_threshold`, `model_name`, `supported` |
| Thresholds | `YOLO_CONFIDENCE_THRESHOLD` (default `0.40`) in backend `config.py`; inference runs at `imgsz=224` (the model's trained input size). Below the threshold the result abstains: `detected: false`, crop `unknown`, disease `No confident detection`. |
| Integrity | SHA-256 checks are on by default for `models/best.pt`, `yolov8n-cls.pt` and `models/domain_guard.npz` (`MODEL_SHA256`, `PLANT_GATE_SHA256`, `DOMAIN_REFERENCE_SHA256`). Override after an approved retrain, or set a value to an empty string to disable that check. |

**How the frontend interprets results**

- `is_healthy` (or a label matching `healthy`) renders as **HEALTHY**; anything else as **DISEASED**.
- A severity tier is derived from the model's own confidence: `≥ 0.60 → high`, `≥ 0.35 → medium`, otherwise `low` (healthy results are excluded).
- No severity, accuracy, or geolocation value is invented anywhere in the pipeline — only what the model actually returns.

**Honest scope note:** the deployed model is a *classifier*. It returns class probabilities, **not bounding boxes**. The 3D markers therefore represent *where the virtual drone was looking* (documented virtual projection), not pixel-verified lesion locations. See [Current Limitations](#-current-limitations).

---

## 🌾 3D Farm & Drone Visualization

All 3D code lives in `src/three/` as framework-agnostic modules; React only mounts/unmounts the controller and mirrors UI state into it.

| Module | Responsibility |
| --- | --- |
| `FarmSceneController.js` | Owns the renderer, camera, scene graph, and the single animation loop. Exposes `setScanning()`, `setDroneSpeed()`, `setAiMarkers()`, `highlightAiMarker()`, marker picking, mission state, and full `dispose()`. |
| `scene.js` | Builds the scene, lighting, ground plane, instanced crop field, and the demo disease zones. |
| `drone.js` | Builds the virtual drone model (body, arms, rotors) with rotor spin states for active/idle. |
| `dronePath.js` | Parametric flight paths for all four survey patterns (lissajous/grid/spiral/crosshatch); includes an allocation-free per-frame variant used by the render loop. |
| `droneCamera.js` | Virtual **nadir pinhole camera** model — un-projects a normalized image point onto the ground plane at the drone's capture position. Documented as a virtual camera model, **not GPS**. |
| `aiMarkers.js` | Maps detections to 3D positions (camera projection, with deterministic survey-grid fallback), builds/disposes marker meshes, appear/pulse animations, and selection highlighting. |
| `config.js` | Single source of truth for field size, demo disease zones, severity colours, and drone constants — shared by the scene and the HUD. |

`FarmViewer3D.jsx` connects it all: it creates the controller once, feeds it AI detections and selection state as props, renders the HUD (WEBGL badge, scanning status, altitude, disease count), and disposes everything on unmount. React re-renders never rebuild the Three.js scene.

---

## 🛠️ Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite 8 |
| 3D | Three.js 0.160 |
| Styling | Tailwind CSS 3 + custom CSS design tokens |
| Language | JavaScript (ES modules) |
| AI serving | Ultralytics YOLOv8n-cls + DomainGuard (in-process in FastAPI) |
| Backend | FastAPI, Uvicorn (Python 3.11) |
| Database | MongoDB (Motor / pymongo, Atlas-ready) |
| Auth | JWT (PyJWT) + bcrypt password hashing |
| Testing | pytest (backend) |
| Containerization | Docker (backend, CPU-only PyTorch) |
| Deployment | Vercel (frontend) · Docker or Modal (backend) |

---

## 📁 Project Structure

### Frontend (this repository)

```text
Agriscan-3D-frontend/
├── index.html
├── package.json
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
├── .env.example              # environment template (placeholders only)
└── src/
    ├── App.jsx               # page composition + scan state + selection state
    ├── main.jsx
    ├── index.css
    ├── components/
    │   ├── Navbar.jsx            # navigation
    │   ├── FarmViewer3D.jsx      # 3D scene host + HUD overlay
    │   ├── StatsCards.jsx        # field intelligence dashboard
    │   ├── ScanDashboard.jsx     # live scan dashboard
    │   ├── ImageScanner.jsx      # upload → inference → scan report
    │   ├── PredictionHistory.jsx # paginated saved scans (auth)
    │   ├── FieldAnalytics.jsx    # real-data analytics (auth + session)
    │   ├── FieldHealthMap.jsx    # field health overview
    │   ├── AuthPanel.jsx         # login / register / logout controls
    │   └── TeamSection.jsx       # project team
    ├── context/
    │   └── AuthContext.jsx       # JWT session state (login/logout/restore)
    ├── services/
    │   └── api.js                # API client + response normalization
    └── three/
        ├── FarmSceneController.js
        ├── scene.js
        ├── drone.js
        ├── dronePath.js
        ├── droneCamera.js
        ├── aiMarkers.js
        └── config.js
```

### Backend ([Rabiabbasi66/agriscan-backend](https://github.com/Rabiabbasi66/agriscan-backend))

```text
agriscan-backend/
├── Dockerfile                # python:3.11-slim, CPU-only PyTorch, $PORT-aware CMD
├── docker-compose.yml        # full local stack (api, worker, beat, redis, minio)
├── requirements.txt          # pinned production dependencies
├── requirements-dev.txt      # pytest + dev tools
├── train_model.py            # YOLOv8 training script
├── download_dataset.py       # PlantVillage dataset download
├── modal_app.py              # Modal deployment entrypoint (same FastAPI app)
├── models/
│   ├── best.pt               # trained YOLOv8n-cls weights (~2.9 MB)
│   └── domain_guard.npz      # DomainGuard plant-image gate
├── test_images/              # sample images for manual testing
├── tests/                    # pytest suite (auth, predictions, fixes, …)
└── app/
    ├── main.py               # FastAPI app, router registry, middleware
    ├── config.py             # pydantic-settings configuration
    ├── database.py           # MongoDB client/lifecycle (env-configured)
    ├── dependencies.py       # JWT current-user dependencies
    ├── security.py           # password hashing / token handling
    ├── routers/              # auth, predict, predictions, farms, health, …
    ├── services/
    │   └── disease_predictor.py  # YOLOv8 + DomainGuard inference (models/best.pt)
    ├── schemas/              # request/response models
    ├── models/               # MongoDB document helpers
    ├── workers/              # Celery tasks (optional batch pipeline)
    └── utils/                # helpers (rate limiter, logger, …)
```

---

## 🔌 Backend API

**Backend repository:** [Rabiabbasi66/agriscan-backend](https://github.com/Rabiabbasi66/agriscan-backend)

The frontend talks to **one backend**. Anonymous and signed-in scans hit the same endpoint; only persistence differs:

### 1. Disease prediction

| | Signed-in (persisted) | Anonymous (not persisted) |
| --- | --- | --- |
| Endpoint | `POST {VITE_API_BASE_URL}/api/v1/predict` | same |
| Auth | `Authorization: Bearer <JWT>` | no header (invalid/expired token → 401) |
| Body | `multipart/form-data`, field `file` | same |
| Persisted to MongoDB | ✅ yes, attributed to the JWT user | ❌ no (`saved_to_db: false`) |

**FastAPI response contract:**

```json
{
  "success": true,
  "data": {
    "disease": "Early blight",
    "crop": "Tomato",
    "confidence": 83.17,
    "is_healthy": false,
    "class_name": "Tomato___Early_blight",
    "class_index": 29
  },
  "inference_time_ms": 3675.43,
  "saved_to_db": true,
  "prediction_id": "6aaec8a9f3e4b1a2c3d4e5f6"
}
```

`saved_to_db` is honest: if MongoDB persistence fails, the prediction is still returned with `saved_to_db: false` and `prediction_id: null`. `normalizePrediction()` maps the FastAPI response into the internal detection format — no frontend component cares which fields came back.

### 2. Prediction history (JWT required)

```
GET {VITE_API_BASE_URL}/api/v1/predictions?page=1&page_size=20
GET {VITE_API_BASE_URL}/api/v1/predictions/{id}
```

Paginated, newest first, and **owner-scoped server-side** — a user can only ever read their own predictions. Invalid ObjectIds return `422`; someone else's prediction ID returns `404`.

### 3. Authentication

```
POST {VITE_API_BASE_URL}/api/v1/auth/register
POST {VITE_API_BASE_URL}/api/v1/auth/login
POST {VITE_API_BASE_URL}/api/v1/auth/refresh-token
POST {VITE_API_BASE_URL}/api/v1/auth/logout
POST {VITE_API_BASE_URL}/api/v1/auth/change-password
GET  {VITE_API_BASE_URL}/api/v1/auth/me
```

Login returns a short-lived JWT access token and a rotating refresh token. The frontend stores both in `sessionStorage` for the tab session only, retries one time on `401` after refreshing, and revokes the session on logout. A password change invalidates all old tokens. Invalid or expired sessions clear the local session and return the UI to signed-out state — anonymous scanning keeps working.

---

## 🚀 Getting Started (Frontend)

### Prerequisites

- **Node.js** 18+ and npm
- **Git**
- A modern browser (the 3D scene uses WebGL via Three.js `WebGLRenderer`)

### Clone both repositories

```bash
git clone https://github.com/Rabiabbasi66/Agriscan-3D-frontend.git
git clone https://github.com/Rabiabbasi66/agriscan-backend.git
cd Agriscan-3D-frontend
```

### Install

```bash
npm install
```

### Environment Variables

Copy the template and fill in what you need — every variable is optional; the app has built-in defaults:

```bash
cp .env.example .env.local
```

```dotenv
# .env.local — never commit this file
VITE_API_BASE_URL=http://localhost:8000
```

| Variable | Purpose | Default when unset |
| --- | --- | --- |
| `VITE_API_BASE_URL` | FastAPI backend base URL (auth, predict, history, analytics) | `http://localhost:8000` in dev; **required** in production builds (build fails loudly without it) |

> Vite inlines `VITE_*` variables **at build time** — after changing them, restart the dev server or redeploy.

### Run

```bash
npm run dev        # development server (http://localhost:3000)
npm run build      # production build → dist/
npm run preview    # serve the production build locally
```

---

## 🖥️ Backend Setup

The FastAPI backend lives in its own repository:

```bash
git clone https://github.com/Rabiabbasi66/agriscan-backend.git
cd agriscan-backend
```

### Local (Python)

```bash
python -m venv venv
venv\Scripts\activate            # Windows  (source venv/bin/activate on Linux/macOS)
pip install -r requirements.txt
```

Create a `.env` in the backend directory (never commit it). Required variable **names** (see `backend/.env.example` for details):

```dotenv
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>/<database>
MONGODB_DB_NAME=agriscan
JWT_SECRET_KEY=replace-with-a-long-random-secret
ALLOWED_ORIGINS=["http://localhost:3000"]
```

Other notable settings: `MAX_UPLOAD_SIZE` (10 MB), `JWT_EXPIRE_MINUTES`, `YOLO_CONFIDENCE_THRESHOLD` (0.40), `ENABLE_DOMAIN_ROUTERS` (leave `false` — see below), and `CORS_ORIGIN_REGEX` (default empty = match nothing extra beyond `ALLOWED_ORIGINS`).

Start the API **from the backend directory** (the trained model must be at `models/best.pt`, and `models/domain_guard.npz` for the DomainGuard gate):

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Set `ULTRALYTICS_SAFE_LOAD=1` (already set in the Docker image, Modal, and the Hugging Face Space) so `.pt` checkpoints load with `torch.load(weights_only=True)`. `MODEL_SHA256`, `PLANT_GATE_SHA256`, and `DOMAIN_REFERENCE_SHA256` default to the digests of the bundled files, so a SHA-256 check runs before each model file loads. Set a variable to an empty string to disable that check, or update it after an approved retrain.

Note: the rate limiter is **single-worker only** — run one uvicorn worker, or swap in Redis before scaling out.

### Docker

```bash
docker build -t agriscan-backend .
docker run -p 8000:8000 --env-file .env -e PORT=8000 agriscan-backend
```

The image is production-oriented: Python 3.11 slim base, **CPU-only PyTorch** (installed from the official CPU wheel index, avoiding the multi-GB CUDA stack), and a `CMD` that honours `$PORT` with `7860` as the container default for Hugging Face Spaces (`uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860}`). All secrets are injected via environment variables — none are hardcoded or baked into the image. For the full local stack use `docker compose up` (add `--profile monitoring` for Flower; the `flower` service is optional and its package is not in `requirements.txt`).

The API then serves at `http://localhost:8000` (docs at `/docs`); set the frontend's `VITE_API_BASE_URL=http://localhost:8000` for local development.

---

## 🔐 Environment Variables & Security

- **Frontend (public, build-time):** `VITE_API_BASE_URL`. Anything prefixed `VITE_` is embedded in the shipped JavaScript bundle — never put secrets behind that prefix. There is intentionally **no** `VITE_API_KEY`/`VITE_AUTH_TOKEN`/`VITE_API_URL`: all inference goes through the FastAPI backend.
- **Backend (private, runtime):** `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET_KEY`, `ALLOWED_ORIGINS`, `CORS_ORIGIN_REGEX`, `MAX_UPLOAD_SIZE`, `YOLO_CONFIDENCE_THRESHOLD`, and optional integration keys. These are supplied through environment variables / container secrets and are **never** hardcoded in source.
- `.env`, `.env.local`, and `backend/.env` are **gitignored**; only placeholder-only `.env.example` files are tracked.
- Passwords are bcrypt-hashed; JWTs are signed with a configuration-provided secret and expire; prediction ownership is derived from the **verified JWT subject**, never from a client-supplied user ID.
- Refresh tokens rotate on every refresh. Reusing an old refresh token revokes the whole session chain; this is intended replay protection. Two tabs that share the same stored refresh token can therefore sign each other out if they refresh at the same moment.
- Never commit real credentials, MongoDB URIs, or API keys to either repository.
- **Model files:** checkpoints load with `ULTRALYTICS_SAFE_LOAD=1` (safe `weights_only` loader). SHA-256 checks are enabled by default through `MODEL_SHA256`, `PLANT_GATE_SHA256`, and `DOMAIN_REFERENCE_SHA256`; set one to an empty string only when you intend to disable that check.
- **Known advisory:** `Pillow 13.0.0` has one open advisory (`GHSA-rr9w-vmjp-9cg9`) in `ImageMath` division. This app does not use `ImageMath`. Replace Pillow when a fixed release is published.

### Rotating a secret

Rotate a secret at once if it may have leaked (commit, log, screenshot, shared file):

1. **`JWT_SECRET_KEY`** — generate a new random value of at least 32 characters. Set it in the deployment environment or local untracked `backend/.env`, then restart the API. All existing access and refresh tokens stop working, so users sign in again.
2. **`MONGODB_URI`** — change the database user password in MongoDB Atlas, put the new URI in the environment, then restart the API.
3. **`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`** — create a new access key in IAM, replace the old key in the environment, restart, then deactivate and delete the old key.
4. **`CLASSIFIER_API_KEY`** — issue a new key on the classifier service, update the environment, and restart the API.
5. **Check the result** — confirm the new value is stored only in deployment secrets or local ignored `.env` files. Run `git status` and confirm no secret file is staged or untracked.
6. **Old values** — remove the old value from every environment, CI secret, and deployment setting. Do not reuse it.

---

## 🧪 Testing

**Backend** — pytest suite covering authentication, prediction persistence, owner-scoped history, and database configuration (mocked MongoDB; no live server required):

```bash
cd agriscan-backend
pytest -q
```

**Frontend** — zero-dependency API tests plus the production build:

```bash
npm test
npm run build
```

Then verify the scan → report → 3D marker flow manually.

---

## 📸 Screenshots / Demo

Current captures are stored in `screenshots/` (`final-scene.png`, `final-drone-zoom.png`, `prod-hero.png`). The live application is the best demo: **[https://agriscan-3d.vercel.app](https://agriscan-3d.vercel.app/)**

---

## 📦 Deployment

| Component | Platform | Status |
| --- | --- | --- |
| Frontend (this repo) | **Vercel** | ✅ Live — [https://agriscan-3d.vercel.app](https://agriscan-3d.vercel.app/) |
| FastAPI backend + YOLOv8 | Docker image or **Modal** (`modal_app.py`) | Config is in the backend repo. A live Modal endpoint is reachable, but it runs an older build until redeployed. Docker build was not run in the local verification environment |

The frontend is deployed by connecting this repository to Vercel (`npm run build`, output `dist/`, framework Vite). Set `VITE_API_BASE_URL` as a Vercel environment variable, and **redeploy** after changing it (Vite inlines it at build time). The backend's CORS is configuration-driven (`ALLOWED_ORIGINS` + optional `CORS_ORIGIN_REGEX`), so the Vercel domain can be allowed without code changes.

---

## 🔗 Related Repositories

| | Link |
| --- | --- |
| **Frontend** (this repo) | <https://github.com/Rabiabbasi66/Agriscan-3D-frontend> |
| **Backend** (FastAPI + YOLOv8 + MongoDB) | <https://github.com/Rabiabbasi66/agriscan-backend> |
| **Live Application** | <https://agriscan-3d.vercel.app/> |

---

## 👨‍💻 Project Team

| Member | Role | Focus |
| --- | --- | --- |
| **Fazal-E-Rabbi Abbasi** | Lead Backend & AI Engineer | FastAPI REST APIs · JWT authentication · MongoDB database design · YOLOv8 training & deployment · AI inference pipeline · backend deployment |
| **Talal Yousaf** | Frontend Developer & AI Consumer | React UI · FastAPI/API integration · authentication · image upload · dashboards · responsive design |
| **Seemab Jadoon** | 3D Visualization Engineer | Three.js/WebGL 3D farm · terrain & lighting · camera controls · animations · rendering performance |

---

## 🎓 Final Year Project

AgriScan 3D is developed as a **Final Year Project (FYP)** for the **Software Engineering** program at **Sarhad University of Science & Information Technology (SUIT)**. The project spans the full engineering lifecycle: AI model training, backend API design, database persistence, security, 3D client engineering, and cloud deployment.

---

## 🚧 Current Limitations

Stated openly, as project scope rather than failures:

- **Rendering is WebGL.** The Three.js scene renders through `WebGLRenderer` — stable and universally supported. Three.js' experimental WebGPU backend is tracked as future work once it matures.
- **The AI model is a classifier.** It returns class + confidence per image — no bounding boxes — so the 3D markers cannot represent pixel-verified lesion positions.
- **Marker positions are a documented virtual projection, not GPS.** Detections are mapped through a simulated nadir pinhole camera at the drone's capture position (with a deterministic survey-grid fallback). This is deterministic and consistent with the flight path, but it is **not** real geospatial ground truth — the UI labels it accordingly. Real GPS/telemetry integration would slot in behind the same `setAiMarkers()` API.
- **The drone is virtual.** It simulates the survey workflow in the browser; it does not control physical hardware.
- **Backend deployment needs a redeploy.** A live Modal endpoint is reachable, but it runs an older build than the current local code. Signed-in features (history/analytics persistence) need that backend redeployed from the current code; anonymous scanning works without it.
- **PlantVillage scope.** Detection covers the crop/disease classes the model was trained on (38 PlantVillage classes); out-of-domain imagery yields lower-confidence predictions.

---

## 🔮 Future Improvements

Planned work — **not** implemented yet:

- **Real geospatial mapping** — replace the virtual camera projection with actual drone GPS/telemetry + geotagged imagery, keeping the existing marker API.
- **Object-detection upgrade** — a YOLOv8 detection/segmentation model returning bounding boxes, enabling pixel-accurate lesion placement and per-lesion markers.
- **Model evaluation & expansion** — published accuracy benchmarks, more crops/disease classes, and field-collected training data.
- **Native WebGPU rendering path** via Three.js' WebGPURenderer as the renderer matures.
- **Production backend rollout** — managed container deployment with secrets, autoscaling, and monitoring.
- **Deeper analytics** — historical disease trends and field-level heatmaps built on the persisted prediction data.

---

## 📄 License

No license has been specified for this repository yet. All rights are reserved by the project team until a license is added.

---

## 🙏 Acknowledgements

- [Ultralytics YOLOv8](https://github.com/ultralytics/ultralytics) — model architecture, training, and serving
- [PlantVillage dataset](https://www.kaggle.com/datasets/emmarex/plantdisease) — crop disease image corpus used for training
- [Three.js](https://threejs.org/) — 3D rendering
- [React](https://react.dev/) and [Vite](https://vite.dev/) — application framework and tooling
- [FastAPI](https://fastapi.tiangolo.com/) — backend API framework
- [MongoDB](https://www.mongodb.com/) — prediction persistence
