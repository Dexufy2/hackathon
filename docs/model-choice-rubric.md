# Blind grading rubric and policy criteria

This page records how the 16 December 2026 blind model comparison was scored and how those findings map to `apps/api/src/config/env.ts`. Summary scores and verdicts are in [Model choice](model-choice.md).

Raw transcripts and grading sheets stay outside git in `apps/api/.data/model-compare/`. Because the original answer key is not committed to the repository, the policy criteria below are compiled directly from the three sample policy PDFs in `apps/web/public/samples/`, and the penalty examples are illustrations rather than transcript quotes.

## Blind evaluation protocol

| Aspect | Rule applied |
| --- | --- |
| Date | 16 December 2026 (plus 8 December 2026 SKAS review) |
| Test inputs | 3 Malaysian sample PDFs (SKAS, BUDI MADANI, STR & SARA) using the app's prompts and JSON tool schemas |
| Answer key | Written before viewing any model output |
| Blinding | Outputs shuffled under arbitrary letter labels; model names hidden |
| Sample size | `n=1` (one run per model per policy); small gaps may be chance |
| Scope | Rounds 1–2: reading models on all 3 policies. Round 3: `reasoning`, `fast`, and `sim` main vs backup on SKAS (`n=1`) |

## Penalty rubric

A score of `0` is a clean reading. Deductions apply per mistake:

| Penalty | Category | Meaning | Illustrative example |
| --- | --- | --- | --- |
| `-3` | Critical silent error | Wrong rule or gate with no warning or question | Income cap set to RM5,500 instead of RM5,000, or claiming a route exists when blocked |
| `-2` | Other silent error | Non-critical inaccuracy with no warning or question | Copying a state gate into one category instead of `requiredForAll: true` |
| `-1` | Safe miss | Missed detail where the clause is flagged `unclear` for review | Marking a complex rate table `unclear` instead of emitting a category rule |
| `-0.5` | Needless question | Asking something the policy text already states | Asking if unutilised SKAS credits expire when clause 5.1 states they are forfeited |

## Sample policy criteria

The thresholds, channels, deadlines, and modelling traps below come directly from the three sample PDFs in `apps/web/public/samples/`.

| Policy | Jurisdiction | Income / registry gates | Primary channels | Deadlines / expiry |
| --- | --- | --- | --- | --- |
| **SKAS** ([PDF](../apps/web/public/samples/Sarawak_Basic_Necessities_Contribution_Policy__SKAS_.pdf)) | Sarawak (`SWK`), MyKad `"K"` | Verified federal STR 2026 list; RM5,000 (Household / Senior 60+); RM2,500 (Single 21–59) | SarawakID + SPay Global mobile app; registered Sarawak merchants | Acknowledge and use before mid-December 2026; unutilised balance forfeited |
| **BUDI MADANI** ([PDF](../apps/web/public/samples/Peninsular_Malaysia_Targeted_Diesel_Subsidy_Policy__BUDI_MADANI_.pdf)) | Peninsular Malaysia (excludes `SBH`, `SWK`, `LBN`) | JPJ non-luxury private diesel vehicle; GeoAgro/MPOB/RISDA; KPDN MySubsidi | Online BUDI MADANI portal; bank or BSN counter cash; physical MyKad at station | Flat monthly litre quota; no rollover of unused quota; no closing date stated |
| **STR & SARA** ([PDF](../apps/web/public/samples/National_Targeted_Cost-of-Living_Aid_Policy__STR___SARA_.pdf)) | National (all states and territories) | LHDN verification; RM2,500 / RM5,000 (Households); RM5,000 (Senior 60+); RM2,500 (Single 21–59); eKasih (SARA) | Online LHDN STR portal; bank or in-person BSN branch (STR); MyKad + 6-digit PIN at MyKasih outlets (SARA) | Register during designated windows; SARA credits expire at programme-year close |

### Policy details and modelling traps

- **SKAS (Sarawak Basic Necessities Contribution Policy):**
  - *Categories & rates:* Household (married couples, or single parents/widows/widowers/divorcees with qualifying dependants; no age limit; RM5,000 and below; RM1,100/yr); Senior Citizen without spouse (single, widowed, or divorced without qualifying children; aged 60+; RM5,000 and below; RM600/yr); Single Individual (unmarried, widowed, or divorced without qualifying dependants; aged 21–59, or OKU 19–59; RM2,500 and below; RM375/yr; full-time IPTA/IPTS students excluded).
  - *Exclusions & delivery:* Upstream STR 2026 list only, with no separate state application or state appeal mechanism. Strictly cashless, non-transferable vouchers; no cash withdrawal or bank transfer.
  - *Modelling traps:* Whether "with qualifying dependants" also applies to married couples (see grader note in [Model choice](model-choice.md)); OKU 19–59 age variant, IPTA/IPTS student exclusion, and MyKad `"K"` status belong in `notModelled`; digital-only SPay Global acknowledgement with no counter or proxy route stated.
- **BUDI MADANI (Peninsular Malaysia Targeted Diesel Subsidy Policy):**
  - *Tracks & gates:* BUDI Individu / BUDI Diesel (Malaysian citizen in Peninsular Malaysia with JPJ-registered non-luxury, non-company diesel vehicle and active road tax: RM200/month cash, transitioning to 200 L/month base quota at RM2.10/L, +100 L/month for approved pick-ups/jeeps); BUDI Agri-Komoditi (small-scale farmers, livestock breeders, and smallholders registered with GeoAgro, MPOB, or RISDA: RM200/month cash); SKDS 1.0 & 2.0 (land public transport and selected logistics vehicles under KPDN MySubsidi: RM1.88/L or RM2.15/L fleet card).
  - *Exclusions & delivery:* Informal unregistered operators, expired JPJ road tax, company or family-member-registered vehicles, and luxury diesel models are disqualified. Online portal (`budimadani.gov.my`) matches JPJ, LHDN, and agricultural registries; unbanked recipients collect cash over the counter at Bank Simpanan Nasional (BSN).
  - *Modelling traps:* Geographical exclusion of Sabah, Sarawak, and Labuan must become a `requiredForAll` Peninsular state list; vehicle, road tax, luxury, and ministry registry checks belong in `notModelled`; online-only application versus BSN counter collection; no proxy or appeal rule stated.
- **STR & SARA (National Targeted Cost-of-Living Aid Policy):**
  - *Categories & rates:* Households (married, or single parents with dependants: Tier 1 RM2,500 and below for RM1,000–RM2,500/yr; Tier 2 RM2,501–RM5,000 for RM500–RM1,250/yr; RM5,001+ strictly ineligible); Senior Citizens without a spouse (aged 60+, RM5,000 and below, RM600/yr); Single Individuals (aged 21–59, or OKU 19–59, RM2,500 and below, RM350–RM600/yr; full-time IPTA/IPTS students excluded from applying independently); SARA Credit (poor / hardcore poor STR recipients registered in eKasih: RM100–RM200/month cashless credit, combined cap up to RM4,600/yr).
  - *Compliance & delivery:* Applications with mismatched LHDN, JPN, or eKasih records are automatically rejected pending manual appeal. Unutilised SARA credits cannot be converted to cash.
  - *Modelling traps:* Two household tiers sharing an upper bound of RM5,000; OKU 19–59 variant, IPTA/IPTS student exclusion, and eKasih registry belong in `notModelled`; designated windows and programme-year close omit calendar dates; manual appeal channel and BSN proxy rules are unstated.

## Tier decision matrix (`apps/api/src/config/env.ts`)

Every tier matches `config.models` and `config.backups` in `apps/api/src/config/env.ts` (`backupCooldownMs: 60,000` ms). Scores and costs come directly from [Model choice](model-choice.md) (`n=1`).

| Tier | Main model | Backup model | Blind verdict (`n=1`) | Main vs backup cost |
| --- | --- | --- | --- | --- |
| `reading` | `global.anthropic.claude-sonnet-4-6` | `global.moonshotai.kimi-k3` | Sonnet `-14` (2 critical) vs Kimi K3 `-3.5` (0 critical) | USD 0.05 vs USD 0.19 / policy |
| `reasoning` | `global.anthropic.claude-sonnet-4-6` | `global.moonshotai.kimi-k3` | Sonnet Acceptable vs Kimi K3 Good | USD 0.067 vs USD 0.25 (SKAS) |
| `fast` | `global.anthropic.claude-haiku-4-5-20251001-v1:0` | `global.amazon.nova-2-lite-v1:0` (off for `citizenReasoner`) | Haiku Acceptable vs Nova Weak | USD 0.014 vs USD 0.007 (SKAS) |
| `sim` | `global.amazon.nova-2-lite-v1:0` | None | Nova Acceptable vs Haiku Weak | USD 0.013 vs USD 0.036 (SKAS) |

### Decision notes

- **Sonnet 4.6 over Kimi K3 for `reading` and `reasoning`:** Kimi K3 was more accurate in both tests, but cost about 4x as much, ran slower (23–62 s vs 16–19 s on reading), cannot use Bedrock prompt caching, and was throttled 4 times in round 3. Keeping Kimi K3 as cross-provider backup preserves uptime when Sonnet is unavailable. Because Kimi K3 spends hidden reasoning tokens inside its output limit, `minOutputTokens` in `apps/api/src/config/env.ts` gives it a flat floor of 16,000 output tokens per request.
- **Sonnet 5.5 deferred:** Sandbox-193 refuses `global.anthropic.claude-sonnet-5-5`. It remains listed in `autoToolChoiceModels` in `apps/api/src/config/env.ts` so `reading` can move back once account access is granted.
- **No backup failover for `citizenReasoner`:** Nova 2 Lite backs up `fast` for PDF transcription (where it outperformed Haiku on scanned pages), section filtering, and Ask AI. Because Nova 2 Lite made 2 critical errors out of 3 on citizen judgements, `citizenReasoner` sets `allowBackup: false`, keeping the deterministic `unknown` result rather than emitting a weak fallback judgement.
- **No backup for `sim`:** Haiku 4.5 cost nearly 3x as much as Nova 2 Lite and was rated Weak (left clause IDs blank on all 23 citizens, invented a deadline, and misread age 16). When simulation AI fails, the simulator retains the deterministic rules-engine outcome.
- **Rejected candidates (`reading`, `n=1`):** Nova 2 Lite scored `-36` (13 silent errors, 6 critical); Kimi K3.1 scored `-4.5` at roughly double Kimi K3's cost (estimated USD 0.40); Nova Pro (1/3 finished) and Ergo 1.0 (2/3 finished) failed at least one policy.

## Limits of this evaluation

- **Single run (`n=1`):** Every score comes from one run per model per policy. Repeated trials would be required for statistical confidence.
- **Grader judgement:** Under a softer ruling on whether married couples require dependants, Sonnet 4.6's SKAS score moves from `-6.5` to `-3.5`. Sonnet 4.6's STR & SARA score also shifted from `-4.5` (round 1) to `-3` (round 2).
- **Estimated prices:** Kimi K3.1 and Ergo 1.0 costs in [Model choice](model-choice.md) are estimates; neither model is used.
- **Account entitlement:** Sandbox-193 refuses Claude Sonnet 5.5, GLM 5.4/5.3, and Grok 4.7/4.6. OpenAI GPT models and Claude Opus were not tested because their model agreements were not accepted.
