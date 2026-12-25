# SmartHub Ultra: AI Engineering Studio

The local desktop workspace now has a separate original-code builder. The hosted
Netlify pages preserve the deterministic Quick Start and show the local-builder
requirements. They do not send prompts to a remote model or claim to code online.

## Start from the existing checkout
1. Install Node.js 22+ and Ollama if not already installed.
2. In this repository, run `npm ci --ignore-scripts`.
3. Check `ollama list`. Use an installed coding model (default
   `qwen2.5-coder:7b`); no automatic downloads. If needed, deliberately install
   a model with Ollama. Start Ollama normally.
4. Optionally set the model in PowerShell:
   `$env:SMART_HUB_CODER_MODEL = 'qwen2.5-coder:7b'`.
5. Run `npm run workspace`. Open the exact URL printed (default
   `http://127.0.0.1:4177`).

Describe an original offline string-to-string text/data bot or load a text,
Markdown or JSON blueprint. The architect model suggests components, assumptions
and example tests, or asks a clarifying question. Review the exact results,
approve and build. The coding model writes JavaScript files. A separate
WebAssembly JavaScript runtime executes each reviewed case in a fresh sandbox.
Up to two repairs are attempted using the failure reports, without replacing the
reviewed expectations. A complete package is downloadable only if every case
passes. It contains the actual source, architecture, runtime, test cases,
verification evidence and launch instructions.

## Boundaries
- No cloud AI service, model fees, external APIs or account connections.
- No arbitrary shell, Python, subprocess, filesystem, device access or dependency
  installation by generated source. Only synchronous, bounded offline JavaScript
  with relative project imports is executed.
- Generated code is untrusted. Review it before using it outside the supplied
  restricted runner. The runner limits memory and execution time and provides
  no host APIs; it is not a formal security certification.
- Examples suggested by a model are not independent behavioral requirements
  until reviewed by the operator. The verifier compares exact outputs; passing
  examples cannot certify arbitrary inputs, correctness, or production readiness.
- Current integration tests use synthetic model responses. Actual Ollama model
  quality, latency and hardware readiness must be measured separately.
