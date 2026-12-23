# Smart Hub Ultra — verified local workspace
This is a working, dependency-free local bot creator and deterministic executor in the original repository, not proof that the older Firebase application is production-ready.

Run Node.js 22 or newer: `npm run workspace`, then open http://127.0.0.1:4177. No dependency install, Firebase account, API key or online connection is needed. Run `npm run test:workspace` first.

Create an Echo, Greeting, Text Analytics, Checklist, FAQ responder or Notification Draft bot. Supply an input and optionally the exact expected output. Execute the bot: output is computed, and PASS/FAIL is determined by exact comparison. An execution with no expectation is not presented as verified. Create/import/export/delete blueprints and export receipts. The local browser retains up to 100 bots and 200 recent run receipts. Data is only in this browser/origin; export to back up and transfer definitions. Reload should retain saved objects. Notification drafts are never sent.

Technical boundaries: no arbitrary code execution, no external dispatch, no API calls, no user credentials, no old Firebase data migration. Local storage is not an encrypted or multi-tenant database. The legacy bot route now directs to the verified workspace; other legacy pages and production configuration remain unchanged. the local launcher serves only the reviewed workspace files. Legacy authentication, cloud data isolation, marketplace, voice, local AI model integration and multi-user collaboration require separate verification before rollout.

## Workflow Lab v2

Use Workflow Lab to create a bounded workflow of up to eight stages. The goal
suggestion uses a local rule-based planner; review the sequence. Add up to twelve
independently specified examples, then run the suite. Failed and blocked cases
count against the score; a blocked stage prevents downstream execution.
Export a data payload only when every case passes and a fresh deterministic
replay matches the recorded outputs. Receipts are browser-local evidence, not
signed or independently audited production attestations. Existing bot records
remain in their original key. Workflow state has its own bounded storage and
detects stale writes from another tab.

For an **optional** actual language model proposal on the computer running the
local server, start Ollama with an installed model, then run `npm run workspace`
and open the exact loopback URL printed by the server. Choose "Suggest with
local Ollama". Default model is qwen2.5:1.5b; use SMART_HUB_MODEL to select an
installed model. The server only sends the goal to the fixed loopback Ollama
endpoint; the proposal is schema-validated and requires human review. It
cannot add arbitrary tools or execute model-generated code. The hosted static
website has no model connection. Model tests use synthetic response fixtures;
real model output and latency still need testing on your Alienware.

`npm run test:workspace` runs the original bot regressions, workflow composition,
verification, rejection, and model proposal tests. `npm run build` builds the
existing multi-page app. No changes to Firebase or external dispatch.

## Netlify release

The existing Netlify project is `hakunas-smart-creator-hub`, linked to
SmartHubUltra. Build the multi-page Vite site and publish only `dist/`;
do not publish the repository root, test sources, logs or local model server.
Existing redirects and manifest are included in the build. Legacy pages compile
but Firebase authentication and external integrations remain unverified.
Use a reviewed GitHub branch and Netlify Deploy Preview before publishing.
