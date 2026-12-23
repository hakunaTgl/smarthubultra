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

## Music composer

The Music composer is a local procedural instrumental generator, not a learned
music model or live trend analyzer. Existing music-named bots using text
analytics can be switched in place; historical failures are retained. Each run
creates a new seeded 8-bar arrangement and verifies its PCM WAV header, duration,
non-silence and bounded amplitude. The receipt stores the score; WAV is rebuilt
on replay and downloadable. Human listening quality and commercial originality
are not certified by a structural pass. No cloud audio calls.

## Agent Project Builder

Creates a complete modular Node.js source project from a tested supported
workflow or procedural music agent: architecture document, launch CLI, reusable
runtime modules, config, independent fixtures, test script, and browser
verification receipt. View the actual source in the browser and export a ZIP.
The source bundle is generated from the tested runtime modules using
`node scripts/sync-project-sources.js`; tests enforce exact source parity
and run the generated projects as separate Node processes. Arbitrary task
integrations still require a new capability implementation; the hosted site
does not pretend to generate unrestricted code through a model.

History has size limits and explicit export-first clear controls; clearing
requires confirmation and preserves saved definitions. Stale tab saves are
rejected based on the stored snapshot. The Netlify build omits the internal
System Test diagnostic page.

## Create from an idea
Start with a few words (music bot, organize my tasks, welcome guests, clean
duplicates and export JSON, FAQ assistant). A bounded planner proposes
capabilities, an ordered workflow and explicit assumptions. For FAQs it asks
for real question/answer pairs rather than inventing them. Unknown or external
actions are not silently implemented. Review or edit the generated example
outputs, then build and test the bot. Expected rejection checks verify optional
required-text and JSON guards, including exported CLI exit status. Test a fresh
input, play a generated instrumental, inspect files or download the complete
codebase. Save accepted guided plans locally, and rebuild them on reopening.
Generated fixtures are examples based on the reviewed plan, not independent
real-world acceptance criteria. The optional local Ollama suggestion is held
against the original generated example outputs and rejection checks; it is not
enabled on the hosted website and no real model success is claimed.
Advanced tools retain the existing browser-local storage and workflows.
