# 8. Configuration and start

**Intent:** One image serves every chapter and every environment. A missing or misunderstood setting should stop the start with a clear message, never lead to emails with the wrong sender or a privacy policy that names somebody else.

## Where a setting belongs

- [ ] Settings are split between the environment (server) and the database (chapter), with a platform default between them. Is it clear for each setting which side it is on, and is anything on the wrong one?
- [ ] Can somebody find out which value applies right now, and where it comes from?
- [ ] Some variables only count at the first start. Is that visible to a person who changes one and waits for an effect?
- [ ] Which decisions are fixed in the code although chapters are likely to want them different? Which settings has nobody ever set to anything else?

## Reading settings

- [ ] Which files read `process.env` themselves instead of going through `src/lib/platform-config.ts`, `src/lib/chapter-import.ts` or `src/lib/config-check.ts`? Is every variable checked somewhere before it is needed?
- [ ] Does any behavior depend on the name of the environment where a setting would say it better? What differs between development, tests, staging and production beyond values?
- [ ] Nothing about a chapter may be fixed during the build. Is there anything that is, such as a literal `NEXT_PUBLIC_` name or a page that no longer renders per request? What would notice it?
- [ ] Settings are cached for a short time in each process. Does everything that changes them clear the cache, and is the delay harmless everywhere else?

## The start

- [ ] Compare the checks before the migrations (`prisma/check-settings.ts`), at the start of the server (`src/instrumentation-node.ts`) and when settings are saved. Do they come from the same definition, and can one accept what another refuses?
- [ ] Is the order in the `CMD` of the `Dockerfile` safe if any step fails or the container restarts in the middle?
- [ ] Do the checks know every state a chapter can be in, including draft and archived?

## Adding a setting

- [ ] Follow a recently added setting through `git log`. How many files did it touch, and would a forgotten one be noticed by the compiler, by a test, or by a chapter?
- [ ] Do `.env.example`, `docs/configuration.md` and the code list the same variables?
