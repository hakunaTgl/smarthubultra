# SmartHub Ultra: AI Engineering Studio

The original-code builder has two inference paths with a shared architecture,
verification and packaging core: browser WebGPU inference on supported devices,
and localhost Ollama on your PC. The hosted Netlify pages preserve Quick Start.
A metered hosted AI service is not connected or enabled.

## Use on the website
Select a supported Qwen coding model and click **Load browser AI** to explicitly
download its public model weights. Compatible WebGPU hardware and sufficient
RAM/storage are required. Actual download sizes and speed vary. The model runs
in a dedicated browser worker; the code verifier runs in QuickJS. No prompts
are sent to a cloud inference service. Stop/unload terminates the model worker.
If the browser lacks support, use the local workspace instead.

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
- Current integration tests use synthetic model responses. Actual Ollama and
  browser model generation, quality, latency and device compatibility must be
  separately measured. Hosted AI could be added with private authentication,
  bounded quotas, server-side credentials and owner approval; do not activate
  a credit-based plan or metered inference without approval.

## Live Bot Playground
The hosted workspace can execute restricted JavaScript source independently of the coding model. Load the example or open an AI candidate with **Test this candidate independently**. Try fresh inputs, set exact expected outputs, append them to the suite and execute 2–12 distinct cases. Each case uses a fresh bounded QuickJS runtime in a dedicated browser worker (local workspace uses the loopback sandbox). A single observed result is not verification; failed, interrupted or changed drafts cannot export a verified receipt. The receipt includes exact inputs, expectations, outputs, measured elapsed times and a SHA-256 of source bytes. It verifies only the tested cases, not production suitability, external integrations, or live model quality.

## Experimental CPU browser coding model
Qwen2.5-Coder-1.5B-Instruct ONNX (pinned revision bd96243, q4) can be selected without WebGPU. Its model file is 1,915,754,790 bytes plus tokenizer/runtime assets. The download is explicit, the model runs in a dedicated worker using one WASM thread, and Stop terminates that worker. CPU mode is for small offline text/data bots only; slow/low-memory devices can fail. The same independent acceptance gate applies. The model's first successful load or a passing mock is not proof that it can create a project. No paid services or keys are needed. Existing GPU and desktop choices remain available.

CPU acceptance evidence: the 0.5B model failed both planning and code generation despite retries. The 1.5B model supplied a valid plan for “Remove duplicate text lines,” and its actual generated standalone function was replayed through the entrypoint adapter and isolated runtime: three independent cases plus an unseen input all returned exactly the expected strings. This is model-generated source evidence, not yet a live browser end-to-end acceptance. Do not advertise general-purpose coding correctness.
