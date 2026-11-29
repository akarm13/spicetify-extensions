# tiddl 3 needs Python 3.13; on 3.12 pip silently installs tiddl 2, whose CLI is different.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TIDDL_HOST=0.0.0.0 \
    TIDDL_PORT=8787 \
    TIDDL_DOWNLOAD_ROOT=/data/downloads \
    CRATE_BRIDGE_DB=/data/jobs.db \
    TIDDL_PATH=/data/tiddl \
    TIDDL_AUTH_FILE=/data/tiddl/auth.json

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir 'mutagen>=1.47' 'tiddl>=3.4,<4'

RUN groupadd --system crate \
    && useradd --system --gid crate --create-home --home-dir /home/crate crate \
    && mkdir -p /opt/crate /data/downloads /data/tiddl \
    && chown -R crate:crate /opt/crate /data

WORKDIR /opt/crate
COPY --chown=crate:crate bridge.py matcher.py tidal_auth.py /opt/crate/

USER crate

EXPOSE 8787
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python3 -c "import os, urllib.request; req = urllib.request.Request(f'http://127.0.0.1:{os.environ.get(\"TIDDL_PORT\", \"8787\")}/health', headers={'Authorization': f'Bearer {os.environ.get(\"TIDDL_TOKEN\", \"\")}'}); urllib.request.urlopen(req, timeout=3)" || exit 1

ENTRYPOINT ["python3", "/opt/crate/bridge.py"]
