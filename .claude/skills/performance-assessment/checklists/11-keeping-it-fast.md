# 11. Keeping it fast

**Intent:** slowness creeps in one import and one query at a time. Somebody should notice before the volunteers do, with means a small team keeps using.

## Would anybody notice?

- [ ] If the scripts of the home page doubled tomorrow, which check or which person would notice? The same for a query that suddenly runs per row.
- [ ] Can the maintainer see that production is slow: duration of requests, slow queries, length of the email runs, memory? What would they look at after a complaint?
- [ ] Do the answers and logs of the jobs contain how long they took and how many are left?
- [ ] Are there complaints, or hints in earlier commits, about slowness? What was done, and does it still work?

## Suitable checks

Suggest at most two, each with the place where it runs and who reacts to it.

- [ ] Would a test on the size of the scripts of the public pages fit into the end-to-end run, which makes a production build anyway?
- [ ] Would a test that counts the queries of the most important routes be stable? The isolation test already has a real database.
- [ ] Are the assumptions behind the limits (emails per evening, rows per import, connections) written where someone will read them before adding a chapter?
- [ ] Before an election: is there a short list of what to look at, and a way to try the expected number of visitors on a copy?

## Proportion

- [ ] Is there code that exists only for speed and makes reading harder? Does its reason still hold, and is it measurable?
- [ ] For each suggestion in this report: would someone notice the difference? If not, it's INFO or left out.
