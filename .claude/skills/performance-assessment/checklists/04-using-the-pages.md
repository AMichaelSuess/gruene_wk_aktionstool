# 4. Using the pages

**Intent:** a tap must have a visible effect at once, also with a list that has grown over a whole campaign.

Test with several hundred actions and, for an action, as many signups as the largest event had.

## Public pages

- [ ] Choosing an action in a long list: does only its card change, or is everything drawn again? Measure before suggesting anything.
- [ ] Filters: does each tap start a request, how long until the list fits the filter, and what is visible in between? Do several quick taps end in the right result?
- [ ] Does the page repeat requests whose answer it already has: when changing between list and map, when going back?
- [ ] Do typing and scrolling stay smooth in the form with the keyboard open?

## Internal area

- [ ] Action list, users, signups: does the page load everything and filter in the browser? From which number does that become slow to load or to use? Which lists contain entries nobody needs any more, such as past actions?
- [ ] After changing one entry: does the page load everything again, or draw all rows again?
- [ ] Are requests that don't depend on each other sent at the same time?
- [ ] Saving an action, cancelling it, inviting somebody: how long does the person wait, for what, and does the page say so? What if they go away meanwhile?
- [ ] Import preview with the largest permitted file: does the page stay usable?
- [ ] Statistics: how long with the data of several campaigns, and is it calculated anew at every visit?

## In the background

- [ ] Do timers, observers and listeners end when the page is left?
- [ ] Which requests are repeated when somebody returns to the tab, such as the check of the session? Is that needed on public pages?
- [ ] Do animations and shadows slow down scrolling on weak phones?
