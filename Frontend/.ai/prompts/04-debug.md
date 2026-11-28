Read `.ai/PROJECT.md` and `.ai/STATUS.md`.
When I share an error, bug, or unexpected behavior, follow this strict protocol:

1. **Reproduce & Isolate:** Identify the exact trigger (input, command, or state) causing the bug. Check recent changes via `git diff` or `git log -n 3` if available.
2. **Root Cause Analysis (No Edits Yet):** Trace the data flow from trigger to crash. Explain in plain English:
   - **Symptom:** What failed.
   - **Root Cause:** *Why* it failed (not just the line number, but the underlying logic flaw).
   - **Blast Radius:** What other files or features depend on this code.
3. **Propose Minimal Fix + Regression Check:** Present the smallest surgical fix and wait for my approval (unless I say "AUTO").
4. **Verify & Lock In:** Apply the fix, re-run the reproduction trigger to prove it is resolved, and add a test or guard so it cannot return.
5. **3-Strike Circuit Breaker:** If a fix fails twice, STOP editing immediately. Re-evaluate your assumptions and ask me for guidance.
6. **Log the Lesson:** Record the bug, root cause, and fix under Decision Log in `.ai/STATUS.md`.
