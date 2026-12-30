# 10. Peaks and growth

**Intent:** the limits of a single small server are fine as long as they are known and further away than the next campaign.

## The busy hour

- [ ] Write down a plausible peak for one chapter and for all together, for example a newsletter to all members: visitors per minute, requests per visit, signups. Say where the numbers come from.
- [ ] Which resource is used up first at this peak: processor, connections, memory, mail server? Support it with a local measurement or a calculation.
- [ ] How does it show then: slower for all, errors for some, or a restart that loses emails waiting in memory? Does it recover by itself?
- [ ] Many people behind one address (a party office, an event with shared Wi-Fi, mobile networks): from how many on do the limits per address refuse honest visitors? Count the requests of one normal visit against each limit, including the search for a language and the calendar.
- [ ] Do the tables of the rate limits stay usable at this number of visitors, since they are limited and refuse new entries when full?

## Shared by all chapters

- [ ] One chapter has its peak: what do the others notice? Go through processor, connections, address search, order of the emails and rate limits.
- [ ] Which durations and amounts grow with the number of chapters, and which only with the size of one? Calculate three, ten and thirty chapters, and name the first limit reached.
- [ ] Is the size of the server known, and would a bigger one help with the first limit, or doesn't it?

## A second container

- [ ] What would no longer be right with two running at once: rate limits, address queue, guards of the jobs, settings cache? During a deployment, are there two for a moment already?
- [ ] Is it written down that the app is meant for one, and does anything stop somebody who starts a second?
