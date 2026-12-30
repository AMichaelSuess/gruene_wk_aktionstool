# 8. Plain language

**Intent:** Words are the cheapest barrier to remove and the easiest to overlook. Someone who has never used the app should understand each text at first reading, without knowing the party, the software or the campaign team.

Read `messages/de.json` and `messages/en.json` section by section, public sections first, and the emails as they are recorded in `src/__tests__/golden/emails/`.

## Words

- [ ] Is each thing called by one name everywhere: page, email, download, guide? `docs/glossary.md` has the terms
- [ ] Are there words from the inside: party jargon, abbreviations ("WK"), technical words ("Token", "Session"), English words in German texts? Would a new volunteer know them, and are they explained once if they are needed?
- [ ] Do buttons name what happens ("Von der Aktion abmelden") rather than "OK", "Weiter" or "Absenden"? Can "abmelden" from an action be confused with logging out?
- [ ] Do links say where they lead, without the sentence around them?

## Sentences

- [ ] Short sentences, one thought each, addressed to the reader, the important part first?
- [ ] Do error texts avoid blame and codes, say what is known, and offer a next step?
- [ ] Is a text ever longer than the decision it helps with? Look at the login pages, which have to explain a procedure most people have never met: a link instead of a password for some, both for others
- [ ] Does the consent to having an account, which is legally necessary and long, come with a short explanation in simple words?
- [ ] Privacy policy and imprint: is there an order, headings and a summary that let people find the one thing they want to know?

## Tone and people

- [ ] Is the form of address the same throughout, in the pages, the emails and the legal texts that aren't bound to a formula?
- [ ] Do the texts include everyone, and is the way they do it readable aloud?
- [ ] Capital letters by style (`case-ui`): does it stay on short labels, or are whole sentences and headlines harder to read because of it? How do screen readers read the short ones?
