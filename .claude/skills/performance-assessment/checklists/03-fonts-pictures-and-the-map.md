# 3. Fonts, pictures and the map

**Intent:** decoration must not delay the content, and must not use up somebody's data plan.

## Fonts

- [ ] Which font files does a first visit load in each theme, and how big are they together? Compare with the size of the scripts.
- [ ] Does every weight and character range that is loaded appear on the page? Do variable fonts carry more than the theme uses?
- [ ] When does the browser learn that it needs the font? Is the text readable until then, and how far does it move when the font arrives?
- [ ] Are there files in `public/` that no style or component refers to? They cost visitors nothing but make the image bigger and confuse.

## Pictures

- [ ] Logo and header picture: are their dimensions close to what is shown, in a modern format? Do phones load a picture that is only visible on large screens?
- [ ] Are pictures resized by the server on request (`next/image`)? Which processor time and disk space does this take in the container, and is it worth it for these files?
- [ ] Is space reserved for each picture before it is loaded?
- [ ] Is the visible header picture loaded with priority, and everything further down later?

## Map

- [ ] How many tiles and bytes does opening the map cause on a phone, and how often are they loaded again when a filter changes?
- [ ] What does the page show if the tile server is slow or refuses? Are list and signup independent of it?
- [ ] Does the expected use fit the rules of the tile server in the settings (`mapTileUrl`), also in the week before an election?
- [ ] Does the map stay smooth with all actions of a large chapter on an old phone? What happens to many actions at the same place?
