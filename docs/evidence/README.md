# Evidence for the readiness check

## T1: what officers see when the AI fails

Taken on 16 December 2026 on a local copy of the app, from code that will be merged with this file. No AWS call was made.

| Screenshot | Time (MYT) | How it was triggered |
|---|---|---|
| [AI too slow](t1-ai-too-slow.png) | 16:41:25 | API started with `AWS_PROFILE=not-signed-in-demo CIVIC_AI_TIMEOUT_MS=1` |
| [AI not reachable](t1-ai-unavailable.png) | 16:41:39 | API started with `AWS_PROFILE=not-signed-in-demo` |

To show it again: start the API with those settings, upload a sample policy and press **Prepare policy**.
