# Production image for NexusGear AI Gaming Storefront
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Create a non-root user for container security
RUN addgroup --system appgroup && adduser --system --ingroup appgroup appuser

# Install runtime dependencies first to leverage Docker layer caching
COPY pyproject.toml README.md ./
RUN pip install --upgrade pip && pip install .

# Copy application source, catalog data, prompt templates, and frontend assets
COPY app ./app
COPY data ./data
COPY prompts ./prompts
COPY frontend ./frontend

RUN chown -R appuser:appgroup /app
USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/', timeout=3)" || exit 1

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --limit-concurrency 10 --timeout-keep-alive 75"]
