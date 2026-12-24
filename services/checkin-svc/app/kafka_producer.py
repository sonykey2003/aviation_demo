from __future__ import annotations

from kafka import KafkaProducer


class LazyKafkaProducer:
    def __init__(self, bootstrap_servers: str):
        self._bootstrap_servers = bootstrap_servers
        self._producer: KafkaProducer | None = None

    def _create(self) -> KafkaProducer:
        return KafkaProducer(
            bootstrap_servers=self._bootstrap_servers,
            acks="all",
            linger_ms=5,
            retries=3,
        )

    def _get(self) -> KafkaProducer:
        if self._producer is None:
            self._producer = self._create()
        return self._producer

    def send(self, *args, **kwargs):
        try:
            return self._get().send(*args, **kwargs)
        except Exception:
            self._producer = self._create()
            return self._producer.send(*args, **kwargs)


def build_producer(bootstrap_servers: str) -> LazyKafkaProducer:
    return LazyKafkaProducer(bootstrap_servers)
