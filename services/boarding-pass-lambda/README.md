# boarding-pass-lambda

AWS Lambda packaging uses `services/boarding-pass-lambda/src/` as the zip root with handler `handler.handler` on runtime `python3.12`.

The local compose image runs `runner.local_runner`, which polls SQS and invokes the same handler contract used by AWS.
