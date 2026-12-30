# 4. Fonts, logos, pictures and map data

**Intent:** The license in the repository can only give away what its authors own. Typefaces, party logos, campaign photos and map data belong to others, and anybody who clones the repository gets them as well. This set asks for the permission behind each one.

## Fonts

- [ ] For every file in `public/fonts/`: which typeface, who owns it, which license, and where is the proof? Which of them does `src/app/globals.css` use at all?
- [ ] The Open Font License asks for its text and the copyright notice to come with the files. Is that so for each font under it? Were files converted or cut down, and does a reserved name forbid using the old name for them?
- [ ] For typefaces made for the party or bought: does the permission cover use on the web by this chapter, use by other chapters, and publishing the files in a public repository? Those are three different things.
- [ ] If a font may not be passed on, does the app work without it, and does the documentation say how each chapter adds its own?

## Party design and logos

- [ ] What do the design rules of the party allow for logo, colors and typeface in a tool of a chapter? Who has confirmed it?
- [ ] Is it clear to outsiders that the EUPL doesn't cover logos and names, and that they may not use them for an app of their own?
- [ ] Do other chapters have the right to the theme they choose, above all to the campaign design of one city (`emerald`)?
- [ ] Are logos of other companies in `public/`, for example left over from a project template? Are they used?

## Pictures and icons

- [ ] For every photo: who took it, who are the people in it, and what was agreed about use in software, by whom, for how long, and after the campaign? A picture made for a website is not automatically cleared for a public repository.
- [ ] Where do icons, flags, map markers and the favicon come from? If they were copied from a library, is it named?
- [ ] Are pictures and documents in `docs/` (screenshots, PDF) free to be published as well?

## Map data

- [ ] Does the map always show the attribution, at all widths, in both languages, in both themes, and with its links working?
- [ ] Do the texts in `src/lib/map-config.ts` fulfill the current terms of the tile server, including notices the operator of the server asks for beyond the license of the data (ODbL)?
- [ ] If the environment names another tile server, is the attribution required together with it?
- [ ] Are the terms of the free services kept as the number of chapters grows: volume, identification, one request per second for the address search, no bulk use? The queue in `src/lib/geocoding.ts` counts per process.
- [ ] Coordinates from the address search are stored for each action and appear in the app and calendars. Is OpenStreetMap credited as the source where they are used? Does the amount stay within what the geocoding guideline of the OpenStreetMap Foundation regards as individual results?
