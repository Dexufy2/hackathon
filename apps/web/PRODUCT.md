# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary: Malaysian government programme officers** who draft household cash-aid policies, for example at JKM Sarawak in Kuching or a ministry in Putrajaya. They are policy people, not technical users. Their job: before a policy reaches the public, test the draft on simulated citizens, find who gets blocked and why, fix the wording, prove the fix, and defend every result to a director.

Use scene: a bright office, a 14-inch laptop or a shared 24-inch monitor, printed drafts beside the keyboard.

**Secondary: the judges of AWS CendekiAwan 2026**, who must understand the product within a 5-minute demo (team UwU Cialloo, UTS). They are served by the same screens the officer uses, not by a separate demo mode.

## Product Purpose

Civic Zero lets an officer catch the barriers in a draft aid policy before real people hit them. The work runs as seven steps:

1. **Prepare:** upload the policy and check how the AI read each clause, answering its questions.
2. **Population:** choose who to test: public DOSM figures for chosen states, or the officer's own private list.
3. **Test:** simulated citizens go through the policy, in rounds.
4. **Issues:** who is blocked, at which clause, and why.
5. **Refine:** revise the clauses, with AI-suggested wording on request.
6. **Results:** the same citizens are replayed on the new version, showing what was fixed and any side effects.
7. **Report:** an A4 impact report.

Success means the officer finds a barrier before launch, fixes it, and can show the evidence: in the demo, SKAS 2026 tested on Sarawak households, with a modelled 86% fewer households facing a barrier after the fix.

## Positioning

- **The AI never decides an outcome.** Who can claim, who is blocked and who isn't covered come from a deterministic rules engine (`@civic/core`). Retests make no AI calls, so results repeat exactly.
- **Grounded citizens.** Simulated citizens come from official DOSM public data, or from the officer's own CSV, whose raw rows never go to the AI.
- **Same citizens, every version.** A revised policy is replayed on the exact citizens that found the problem, so a fix and its side effects are proven rather than claimed.
- **The AI assists, labelled:** it reads the document, proposes edge cases, explains issues, answers questions about an issue, suggests wording and drafts the report summary. Each of these is marked as the AI's.

## Operating Context

- **Input:** a policy document in Bahasa Melayu or English: PDF up to 10 MB, or Word, text or Markdown up to 4 MB. The deployed site takes 4 MiB at most for any file.
- **Output:** an A4 impact report the officer prints or shares, and screens shown to a director.
- **Hosting:** the frontend on Vercel, the API on AWS (Lambda, API Gateway, Cognito sign-in, DynamoDB, S3) in `ap-southeast-5`; a local mode for development.
- **Money:** a USD 20 Bedrock credit for the hackathon, guarded by spend caps per app, per user and per run.

## Capabilities and Constraints

- **Terms the product uses:** policy check, clause, reading, Clarify (the officer's own reading of a clause), test citizens, Situation Map, issue, "needs your judgement", version, retest, impact report.
- **Honesty rules:** impact figures are labelled as modelled estimates. Facts the data can't settle stay "unknown", never guessed. AI text is always marked as the AI's.
- **Confirmation:** every destructive action (delete a check, discard a version, cancel a run, reject a side effect) asks first.
- **Projects are private** to the signed-in officer; there is no sharing between users.

## Brand Commitments

- **Name:** Civic Zero.
- **Voice:** plain English, short sentences, one idea each, no jargon; screen words live in `src/constants/copy.ts`.
- **Policy text** is always shown exactly as the document wrote it, in its own language.

## Evidence on Hand

- **Sample policies** (PDF plus preview image) in `public/samples/`: SKAS 2026 (Sarawak), BUDI MADANI diesel subsidy (Peninsular Malaysia), STR & SARA (national).
- **Security test file:** `docs/allinject.pdf` at the repo root, a SKAS policy laced with prompt-injection attempts.
- **Official data:** the DOSM data pack in `apps/api/data`.
- **Demo:** the submitted demo video and pitch deck (outside the repo).
- **Absences that must not be faked:** no real officer or agency has used it yet, there are no testimonials, and no real citizen data is ever shown. Every person on screen is simulated.

## Product Principles

1. **The officer decides; the AI suggests.** Outcomes come from rules in code, and every AI contribution is labelled and optional.
2. **Evidence, not pitch.** Every screen has to survive being shown to a director: exact clause, exact citizens, exact numbers.
3. **Simpler, not harder.** Each screen is judged from the officer's chair: one clear next action, plain words, and anything that doesn't help the officer's job is removed.
4. **Honest numbers.** Estimates say so, unknowns stay unknown, and the same citizens replay on every version.
5. **Nothing destructive without asking.**

## Accessibility & Inclusion

- **Standard:** WCAG 2.2 AA.
- **Devices:** desktop (1280 to 1440 px, ideally one viewport per screen) and mobile phones are both full targets.
- **Inclusion:** full keyboard use; status meaning must survive colour blindness and greyscale A4 print.
- **Language:** the interface is in English; quoted policy text stays in Bahasa Melayu or English as written.
