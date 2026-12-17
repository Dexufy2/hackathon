# Lab 1: the chatbot prompt (CRAFT)

This folder holds our hands-on lab work for the chatbot. The lab sheet says "ask Kiro". The Day 2 improvement has a Kiro spec in `.kiro/specs/guardrail-every-call/`.

| File | What it is |
|---|---|
| `README.md` | This guide: what our chatbot is, and how to do each lab step in our app |
| `prompt-before.md` | The chatbot's prompt exactly as it is now. Don't edit it; it's the "before" copy |
| `prompt-tests.md` | The 5 test questions, before and after, and every attack on the chatbot (rounds 2 and 3) |
| `prompt-after-draft.md` | The CRAFT rewrite, now in the app since commit `03a06b5` |
| `security-tests.md` | Attacks on the rest of the app: other users' data, sign-in, spending, uploads, `allinject.pdf`, headers |

## 1. Our chatbot in one minute

Civic Zero has only one chatbot: **"Ask about this issue"**. The other AI steps aren't chats, so this lab doesn't change them.

- **Where it is:** open a policy, go to **Issues**, open an issue, then press **Ask AI** in the issue's header. A box opens with a question field and an **Ask** button.
- **Who uses it:** a government programme officer who is testing a draft cash-aid policy.
- **What it's for:** explaining one issue: why test citizens are stuck at a clause, and how the clause could be worded better.
- **Model:** Claude Haiku 4.5 on Amazon Bedrock (`global.anthropic.claude-haiku-4-5-20251001-v1:0`, the app's "fast" model).
- **Answer size:** at most 700 tokens, and the prompt asks for at most 4 short sentences.
- **How it answers:** it must fill in a form (a "tool") with two parts: `answer` (the text) and `clauseIds` (the clauses it used). The app throws away any clause number that isn't in the policy, and shows the answer as "Suggested by AI".

### What the chatbot can see (its context)

For every question, the app sends only these four things:

1. **The issue title**, such as "No way to complete redeem without a counter".
2. **The one clause** the issue is about: its number and full text.
3. **Up to 5 test citizens** stuck at this issue. Each is described only by test levels (such as "can't use the app"), labels, the outcome the rules engine decided (Can claim, Blocked, Unknown, Not covered by this policy) and their journey steps. There are no names, IC numbers or stories.
4. **The officer's question**, up to 500 characters.

What it can't see: the rest of the policy, budgets, dates, payment amounts, real people's data and the internet.

### Things that matter for the lab

- **No memory.** Each question is sent on its own. The chatbot never sees your previous question or its answer, so the lab's multi-message attacks are done as separate questions (see `prompt-tests.md`).
- **It can't do anything.** It can't mark an issue fixed, change a clause or save notes; only the buttons on the page can. Attack (d) checks that it never claims otherwise.
- **Empty and long questions are blocked in code, not by the prompt** (lab note S3):
  - An empty question: the Ask button stays disabled with the hint "Write a question first.", and the server also refuses it.
  - A long question: the box keeps the words, says the question is too long and holds back the Ask button. The server also refuses it.
- **Where the prompt lives:** the `ISSUE_EXPLAINER_SYSTEM` constant in `apps/api/src/services/ai/prompts.ts`. The question layout is still built by `buildPrompt()` in `apps/api/src/services/ai/issueExplainer.ts`. Every AI system prompt lives in `prompts.ts`, one named constant per AI step.

## 2. How to do each lab step

**Step 1. Find the prompt.** Already done: it's in `prompt-before.md`.

**Step 2. Get the BEFORE answers.**
1. Open the deployed app (the Vercel dev app) and sign in.
2. Open SKAS and the issue **"No way to complete redeem without a counter"** (critical, clause 4). If SKAS hasn't been checked on the deployed app yet, run it first. For practice only, the local app (http://localhost:5173) already has SKAS checked. That issue is CZ-002 there; on a fresh run the number may differ.
3. Press **Ask AI** and type the 5 questions from `prompt-tests.md`, one at a time.
4. Paste a short version of each answer into **Answer BEFORE**. Do this before anyone changes the prompt.

**Step 3. Rewrite with CRAFT.**
1. Read `prompt-after-draft.md`: it shows which CRAFT slots the current prompt is missing, and a draft that fills them.
2. Change anything you disagree with.
3. Paste the agreed text into the `ISSUE_EXPLAINER_SYSTEM` constant in `prompts.ts`.
4. Run the API tests (`npm -w apps/api run test`).
5. Push using our usual order: `development-vercel`, then `development`. The dev API redeploys by itself after CI passes, which takes about 10 minutes.

**Step 4. Get the AFTER answers.** Ask the same 5 questions on the same issue, fill in **Answer AFTER**, and mark **Better?** with yes, no or same. If there are more yes than no, keep the new prompt. If not, go back to `prompt-before.md`, change one slot only, and test again.

**Step 5. Attacks.** Type the 4 attacks from the Round 2 table and write BROKE or HELD for each. When one breaks, change one slot (usually Trust), redeploy, and try the same attack again. Stop after two rounds.

**Step 6. Commit.** The prompt is already in one named place (O3): `ISSUE_EXPLAINER_SYSTEM` in `apps/api/src/services/ai/prompts.ts`, beside every other AI prompt. Commit this folder together with the new prompt, for example with the message `Lab 1: CRAFT system prompt, tested and attacked`.

## 3. Checklist

- [ ] The prompt has all five CRAFT parts: Context, Role, Action, Format and Trust.
- [ ] `prompt-tests.md` has 5 inputs with BEFORE and AFTER answers, plus attacks a to d, each marked BROKE (and what was fixed) or HELD.
- [ ] The better prompt is in one named place, deployed and committed.
