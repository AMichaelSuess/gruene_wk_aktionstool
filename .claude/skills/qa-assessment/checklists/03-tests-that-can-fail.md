# 3. Tests that can fail

**Intent:** A green test should mean something. This set looks for tests that run code but would stay green if its result were wrong.

## Expectations

- [ ] Take twenty tests from different folders. What would each one still accept? Watch for checks of a status alone, "was called" without the arguments, "is defined", and loose matches where the exact value is known
- [ ] Do tests of changes look at what is stored or sent afterwards, or only at the answer?
- [ ] Negative checks ("does not contain") pass easily: when the page is empty, a name has changed or the request failed earlier. Is there a positive check next to each? The typed field names (`fields.ts`) solve this for fields only
- [ ] Do tests for a refusal prove that the intended check refused, or would any other error give the same status?
- [ ] Tests that go through a list (`it.each`, loops over files or handlers): do they fail when the list is empty?

## Guards that read code

- [ ] Several tests search the source for patterns (routes, page headers, fields, German words). Could ordinary code be written in a way that the pattern misses? Does the test have a case that proves it still finds something?
- [ ] The isolation test calls each handler with its own IDs as well, to prove that the call works at all. Are entries that skip this, or carry a reason not to test, still justified?

## Breaking things on purpose

- [ ] For the rules of set 2: remove or reverse the rule in a copy and run the tests. Which changes stay green?
- [ ] The same for one condition each in the mail jobs, the limits, the import and the redirects of `src/proxy.ts`
- [ ] Would a mutation tool on a few modules (roles, credentials, clean-up, calendar) tell the team something that this experiment doesn't? Weigh its running time and its noise
