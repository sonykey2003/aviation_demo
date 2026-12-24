# litellm

This image wraps LiteLLM with `config.yaml` for:
- `straits-mock` (OpenAI-compatible mock endpoint)
- `straits-bedrock`
- `straits-bedrock-haiku`

For Bedrock models, ensure model access/inference profiles are enabled in `ap-southeast-1`.
Set `LITELLM_MASTER_KEY`, `MOCK_LLM_API_BASE`, and OTEL env vars at runtime.
