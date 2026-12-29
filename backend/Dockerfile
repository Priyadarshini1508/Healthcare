FROM python:3.11-slim

WORKDIR /app

# Install system build deps minimally
RUN apt-get update && apt-get install -y --no-install-recommends gcc \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY data ./data

# Pre-create storage folders
RUN mkdir -p storage/uploads storage/reports app/ml_models/artifacts

# Train ML models at build time if artifacts are not already present
RUN python -m app.ml_models.train_models

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

