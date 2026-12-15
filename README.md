# Ordinary Life Lab

A **schema-driven, domain-agnostic epistemic workbench** for reconstructing and learning the **history of ordinary life** from raw archival fragments under uncertainty — and transferring those exact investigative habits to new historical eras or empirical domains with zero engine code changes.

- **Live deployment target:** [teoyujie.org/ordinary-life-lab/](https://teoyujie.org/ordinary-life-lab/)
- **Open Scenario Pack Schema:** [`schema/scenario-pack.schema.json`](./schema/scenario-pack.schema.json)
- **Zero runtime dependencies:** pure TypeScript + HTML/SVG + FIPS 180-4 SHA-256 running identically in Bun, Node, and browsers.

---

## Why Deeper, Not Bigger?

Instead of stapling 19 papers into 19 disconnected museum widgets over pre-digested textbook prose, **Ordinary Life Lab** distills the December 2026 research literature into **five orthogonal epistemic primitives** modeled on how top social historians (Carlo Ginzburg, Fernand Braudel, James Francis Warren, Brenda Yeoh) and cognitive learning scientists (Sam Wineburg, Robert Bjork) actually work:

| Primitive | Research Lineage | What the Learner Does |
|---|---|---|
| **1. `ArchiveLens`** | *Mabillon* ([2612.11774](https://arxiv.org/abs/2612.11774)), *VLM Ensembles* ([2612.16771](https://arxiv.org/abs/2612.16771)), *RealHDR* ([2612.17201](https://arxiv.org/abs/2612.17201)) | Inspect raw archival folios (Aged vs. RealHDR legibility toggle) and execute Mabillon zoom-and-verify crops on fields whose 5-VLM calibrated trust falls below `τ = 0.78`. |
| **2. `TemporalLedger`** | *WriTrace* ([2612.21949](https://arxiv.org/abs/2612.21949)), *post-graph-rag* ([2612.14093](https://arxiv.org/abs/2612.14093)), *TimelineAgent* ([2610.25733](https://arxiv.org/abs/2610.25733)), *CoSTA* ([2610.38450](https://arxiv.org/abs/2610.38450)) | Query a strictly additive bi-temporal ledger (`valid_time × recorded_at`, exportable as PostgreSQL DDL with immutability triggers), bind claims to exact character-offset passage spans, and catch Allen-interval anachronisms and retracted-source traps. |
| **3. `HegelLineage`** | *The Hegel Machine* ([2612.13350](https://arxiv.org/abs/2612.13350)), *WorkMem* ([2612.20547](https://arxiv.org/abs/2612.20547)) | Respect the boundary between immutable *Workspace Context* (raw archival evidence) and revisable *Workspace Memory*; narrow a refuted assumption's domain of validity monotonically rather than overwriting history. |
| **4. `SpatialABM`** | *Deterministic Narrative Gravity* ([2611.11212](https://arxiv.org/abs/2611.11212)), *Building NYC with Agents* ([2612.07444](https://arxiv.org/abs/2612.07444)), *Finding Changes on Earth* ([2612.13564](https://arxiv.org/abs/2612.13564)), *DIRA* ([2612.19155](https://arxiv.org/abs/2612.19155)), *ArchaeoRestore* ([2612.18421](https://arxiv.org/abs/2612.18421)) | Compare parcel-level urban footprints across eras (solid intact survey geometry vs. hatched inferred reconstruction), localize structural shifts, and perturb deterministic conservation-law micro-simulations verified by bit-exact SHA-256 digests. |
| **5. `TraceGovernance` & `LearningLoop`** | *TraceMetis* ([2612.05953](https://arxiv.org/abs/2612.05953)), *ELG* ([2612.22093](https://arxiv.org/abs/2612.22093)), *ECHOES* ([2610.34865](https://arxiv.org/abs/2610.34865)), *Code2LiveDeck* ([2612.11425](https://arxiv.org/abs/2612.11425)), *Revise, Replan, Remember* ([2612.21802](https://arxiv.org/abs/2612.21802)) | Track milestone comprehensibility & ELG root-intent divergence, consult the depth-adaptive citation-grounded docent, compile a causal-dependency-checked live deck from verified evidence, and pass blind unseen-source Wineburg transfer probes. |

---

## Bundled Primary-Source Scenario Packs

1. **`sg-kreta-ayer-1901` — Singapore, 1901–1907: Kreta Ayer Shophouse & Rickshaw Coolie** (`social-history`)  
   Grounded in W. J. Simpson (1907) *Report on the Sanitary Condition of Singapore*, Straits Settlements Blue Books / Jinrikisha Department (1901), and Coroner's Inquest tenancy patterns (Warren; Yeoh).
2. **`nyc-orchard-1900` — New York City, 1900–1901: 97 Orchard Street Dumbbell Tenement** (`urban-history`)  
   Grounded in the 1900 U.S. Federal Census (NARA T623), De Forest & Veiller (1903) *The Tenement House Problem*, Sanborn lot footprints, and the Tenement House Act of 1901.
3. **`soho-broad-st-1854` — Soho, London, Sept 1854: Broad Street Pump & Everyday Water Routines** (`epidemiology`)  
   Grounded in John Snow (1855) *On the Mode of Communication of Cholera* (2nd ed., Table I + Workhouse/Brewery/Hampstead controls) and Rev. Henry Whitehead's 1855 St. James Parish Vestry Inquiry.

### Expand to Any New Scenario or Domain (Zero Code Changes)

Any JSON file conforming to [`schema/scenario-pack.schema.json`](./schema/scenario-pack.schema.json) can be:
- Validated via CLI: `bun run cli/validate-packs.ts path/to/your-pack.json`
- Loaded directly in the browser via **Load Custom Pack JSON** — tested automatically against an unseen 1986 aerospace engineering forensics pack (`eng-challenger-1986`) in [`tests/engine.test.ts`](./tests/engine.test.ts).

---

## Quick Start & Objective Verification Oracles

```bash
bun install
bun run verify
```

`bun run verify` executes all six external verification oracles:
1. **NIST FIPS 180-4 SHA-256 vectors + bit-exact simulation replayability** across seeds and counterfactuals.
2. **Selective VLM ensemble calibration** (100% auto-accept accuracy at `τ = 0.78`, routing every degraded field to historian zoom inspection).
3. **Bi-temporal append-only ledger integrity & CoSTA Allen-interval anachronism detection** + PostgreSQL immutability trigger export.
4. **Hegel-Machine monotonic domain-narrowing** (coverage strictly increases while preserving explained facts in the narrowed prior domain).
5. **Zero-code blind domain transfer** (running an unseen 1986 Challenger O-Ring engineering forensics pack end-to-end through all 5 primitives).
6. **Strict TypeScript typechecking + Kowalski light-only CSS compliance + standalone static web build (`dist/`)**.
