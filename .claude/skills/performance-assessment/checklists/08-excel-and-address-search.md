# 8. Excel and address search

**Intent:** one expert who imports a big file must not make the app slow or block saving for everybody else.

## Import and export

- [ ] Measure preview and import with the largest permitted file and with a typical one: duration, memory, and how long the server answers nobody else.
- [ ] Do the limits (file, unpacked size, rows) fit the memory of the container, also with two uploads at once?
- [ ] Is the file read twice, for preview and import? Does it matter at the usual size?
- [ ] How many queries does checking for duplicates and saving take per row?
- [ ] How long can an import take at most, with the permitted number of address searches at the prescribed pace? Do the browser and the reverse proxy wait that long (the settings of the proxy are on the server), and what does the person see meanwhile?
- [ ] Do exports stay within seconds with all signups or actions of a campaign?

## Address search

- [ ] All chapters share one queue. How long does an expert wait who saves a new address while an import runs? Does the page explain it?
- [ ] Does a single save have precedence over an import, or does it wait its turn?
- [ ] Is the same address searched again although its place is already known, from this import, an earlier action or an attempt that found nothing?
- [ ] Are searches stopped or skipped when the service doesn't answer, or does each one wait for its time limit in turn? Calculate the total for a large import.
- [ ] Can the import be finished without the map points and fetch them later? Judge whether the benefit is worth the additional machinery.
