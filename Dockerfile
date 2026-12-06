FROM node:22.23.3-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates libgomp1 libstdc++6 && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json requirements.txt ./
RUN npm ci --omit=dev && python3 -m venv .venv && .venv/bin/pip install --no-cache-dir -r requirements.txt
ENV HF_HOME=/home/node/.cache/huggingface PYTHONUNBUFFERED=1
USER node
RUN .venv/bin/python -c "from faster_whisper.utils import download_model; download_model('base.en'); download_model('tiny.en')"
COPY *.js speech.py ./
RUN node --test
CMD ["node", "index.js"]
