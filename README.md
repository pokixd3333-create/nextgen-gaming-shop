# NexusGear — Next-Gen Gaming Store & AI Assistant

Hardware, console, competitive peripheral, and VR storefront featuring a **Synthwave** UI, a live stock-verified catalog, and an automated shopping assistant with strict anti-hallucination guardrails and deterministic total calculation in Python.

## 4-Layer Decoupled Architecture

1. **Layer 1 — Presentation & Clients (`frontend/`, `app/cli.py`):**
   - HTML5/CSS3/Vanilla JS storefront with three tabs (`Explore Store`, `AI Assistant`, `Cart`), verified product imagery, and complete abstraction of internal LLM infrastructure details.
   - Data engineering CLI built with `Typer` (`batch` and `evaluate`) to process bulk customer queries and benchmark accuracy against `samples/labels.csv`.
2. **Layer 2 — Transport & Exposure (`app/api/routes.py`, `app/main.py`):**
   - Thin FastAPI routes under `/api/v1` using dependency injection (`Depends`) and centralized error handling (`422` validation errors, `502` upstream provider failures).
3. **Layer 3 — Domain Core & Orchestration (`app/core/models.py`, `app/core/assistant.py`):**
   - Cross-validation of catalog SKUs and real-time stock levels using Pydantic v2.
   - 1-pass self-repair loop when structured model output fails schema validation or cites an invalid or out-of-stock SKU.
   - Deterministic calculation of item subtotals, budget compliance (`within_budget`), and human specialist escalation (`needs_specialist` when `confidence < 0.5`).
4. **Layer 4 — Infrastructure & Data (`app/core/catalog.py`, `app/core/llm.py`, `prompts/`, `data/`):**
   - Secure secret loading via `pydantic-settings` (`SecretStr`), automatic exclusion of out-of-stock products (`stock == 0`) from LLM context, versioned Markdown prompt templates (`v2`), and an OpenAI-compatible client with exponential backoff.

## Project Structure

```text
nextgen-gaming-shop/
├── app/
│   ├── api/routes.py        # FastAPI /api/v1 endpoints
│   ├── core/
│   │   ├── assistant.py     # Orchestration, self-repair, deterministic pricing
│   │   ├── catalog.py       # Inventory loader and in-stock filter
│   │   ├── config.py        # Pydantic-settings environment configuration
│   │   ├── llm.py           # OpenAI-compatible SDK wrapper with retries
│   │   ├── models.py        # Domain schemas and catalog cross-validators
│   │   └── prompts.py       # Markdown prompt template loader
│   ├── cli.py               # Typer batch inference and evaluation CLI
│   └── main.py              # FastAPI app factory and static file mount
├── data/catalog.json        # 12-item verified gaming hardware catalog
├── frontend/                # Synthwave storefront (index.html, styles.css, app.js)
├── prompts/                 # Versioned system and recommendation prompts (v2)
├── samples/                 # 20 English benchmark queries and labels.csv
└── tests/                   # Unit and HTTP integration tests (pytest)
```

## Quickstart (Windows PowerShell)

```powershell
# 1. Create and activate the virtual environment, then install dependencies
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# 2. Configure environment variables
Copy-Item .env.example .env
# Edit .env and set your OPENAI_API_KEY (plus OPENAI_BASE_URL and OPENAI_MODEL if using Groq)

# 3. Start the web storefront and REST API
uvicorn app.main:app --reload --port 8000
```

Open `[http://127.0.0.1:8000](http://127.0.0.1:8000)` in your browser to explore the storefront and interact with the **AI Assistant**.

## Batch Inference & Prompt Evaluation CLI

```powershell
# Process all .txt customer queries in samples/
python -m app.cli batch samples --out results.csv

# Compare predictions against ground-truth labels
python -m app.cli evaluate results.csv samples\labels.csv
```

## REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service health check and total catalog item count |
| `GET` | `/api/v1/catalog` | Retrieve live catalog items (`?in_stock_only=true` by default) |
| `GET` | `/api/v1/options` | Available product categories and supported assistant intents |
| `POST` | `/api/v1/assist` | Generate a verified, budget-aware product recommendation |

## Testing & Code Quality

```powershell
ruff check .
ruff format --check .
pytest -v
```

## Prompt Evolution (v1 -> v2)

- **v1 (Baseline):** Initial structured JSON extraction and strict blocking of non-existent catalog SKUs. Exhibited occasional intent ambiguity between `upgrade_advice` and `compatibility_check`.
- **v2 (Calibrated):** Introduces an explicit decision rubric across all 5 supported intents, strict handling of out-of-stock or out-of-catalog requests (`out_of_scope` + `confidence < 0.5`), English-only storefront responses, and calibrated few-shot examples.

## Docker Deployment

Build and start the containerized storefront in the background:

```powershell
docker compose up -d --build
```

Check container status or stop the service:

```powershell
docker compose ps
docker compose down
```

## Live Deployment

- **Production Storefront & API:** https://nextgen-gaming-shop.onrender.com
