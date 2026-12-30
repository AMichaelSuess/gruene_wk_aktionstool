# 1. The first visit on a phone

**Intent:** whoever scans a QR code or opens a shared link should see the action quickly and stay, even with an old phone and little reception.

Measure the home page, a shared link with chosen actions, `/signup` and the embedded form, each in both themes where it makes a difference.

## Until something useful is there

- [ ] Draw the chain of requests: redirect to the language, page, styles, scripts, session, districts, actions. What waits for what, and what of it could start earlier or be left out?
- [ ] How many redirects are there for the addresses people really use: domain without `/de`, without `https`, an old link, a QR code?
- [ ] When does the list of actions appear, and what is on the screen until then? Is it clear that something is loading?
- [ ] Could the server send the first list with the page, since it renders it anyway? What would it save on a slow connection, and what would it cost?
- [ ] What is the largest visible element, in each theme, and what does it wait for?
- [ ] Which requests does a visitor without an account cause that only matter for people who are logged in?

## Until it can be used

- [ ] How long does the page look finished but not react to a tap? Check with a slowed processor.
- [ ] Does anything move under the finger while loading: header, filters, cards, fonts, the bar with the chosen actions?
- [ ] `/signup` after choosing on the home page: what is loaded again although it was just there? How long until the first field can be filled in?

## When the network is bad

- [ ] What happens if one of the requests fails or hangs? Can the person try again without losing their choice or what they typed?
- [ ] Is sending the form visibly under way for as long as it takes, and safe against impatience?
- [ ] Embedded form: how much does it add to the website around it, and does its height jump until it's ready?
