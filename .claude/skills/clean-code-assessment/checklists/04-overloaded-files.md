# 4. Overloaded files and data that travels together

**Intent:** Files that are changed for many unrelated reasons collect mistakes, because each change has to keep everything else in mind. Data without a shape of its own does the same in small.

Combine length with the number of changes from the inventory. A long file that nobody touches is not urgent.

## Pages and components

- [ ] For the longest pages, list their jobs (loading, filtering, selecting, dialogs, saving). Which could leave without passing ten values back and forth?
- [ ] Do state variables depend on each other, so that some combinations make no sense? Could one value describe the situation instead?
- [ ] Is state stored that could be calculated from other state?
- [ ] How many effects does a component have, and can one say for each what triggers it? Does one effect set what another waits for?
- [ ] Is a component steered by so many props that its users have to know its inside?

## Modules

- [ ] For the longest modules in `src/lib/`, what are the reasons to change them? Would two people working on different tasks meet there?
- [ ] Does a function spend its time with the inside of another module's data? Would it be at home there?

## Changes that spread

- [ ] Think through a few ordinary changes: a new category, a new type of email, a new field of an action, a new column in the Excel file, a new role. How many places are there, and which would no compiler or test point out?
- [ ] Are decisions about the same value spread over several `if` or `switch` statements that a table could hold?

## Data

- [ ] Which values always appear together (coordinates, start and end time, contact of an action, first and last name) and are still passed one by one?
- [ ] Which plain strings have rules (times such as `18:30`, days, hostnames, email addresses, tokens)? Is it visible in the code whether the rules were checked already?
- [ ] Are email addresses and hostnames brought into one form at one place, before anything compares them?
