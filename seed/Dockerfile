FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt /tmp/req.txt
RUN pip install --no-cache-dir -r /tmp/req.txt

COPY . /app/seed

RUN useradd -u 10001 -m app && chown -R app:app /app

USER 10001

ENTRYPOINT ["python", "-m", "seed"]
CMD ["run"]

