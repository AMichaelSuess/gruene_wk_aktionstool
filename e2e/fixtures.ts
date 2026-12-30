/**
 * Known test data. prepare-db.ts creates it, the specs refer to it.
 * Each flow that changes data gets its own action, so specs don't depend
 * on each other's order.
 */
export const ADMIN = { email: "admin@gruene-mitte.de", password: "admin1234" };
export const EXPERT = { email: "expert@gruene-mitte.de", password: "expert1234" };

// Volunteers log in with the link alone. The second one is a former expert who
// was never asked for consent.
export const VOLUNTEER = { email: "volunteer@e2e.test", firstName: "Vera", lastName: "Freiwillig" };
export const VOLUNTEER_NOT_ASKED = { email: "former-expert@e2e.test", firstName: "Fritz", lastName: "Ehemals" };

// From prisma/seed.ts
export const TEAM_MITTE_ID = "0197a000-0000-7000-8000-000000000101";

const token = (digit: string) => digit.repeat(64);

export const ACTIONS = {
  // Public sign-up through the list and the form
  publicAction: {
    id: "0197a000-0000-7000-8000-000000000201",
    title: "E2E Infostand am Markt",
    description: "Wir sprechen Leute am Stand an.\nFlyer liegen bereit.",
  },
  // Volunteer with a known unsubscribe token
  unsubscribeAction: {
    id: "0197a000-0000-7000-8000-000000000202",
    title: "E2E Haustür Abmeldung",
    signup: { email: "unsubscribe@e2e.test", cancelToken: token("a") },
  },
  // Expert edits it
  editAction: { id: "0197a000-0000-7000-8000-000000000203", title: "E2E Flyern zum Bearbeiten" },
  // Expert deletes a sign-up on the signups page
  deleteSignup: {
    id: "0197a000-0000-7000-8000-000000000204",
    title: "E2E Plakatieren mit Anmeldung",
    signup: { firstName: "Erika", lastName: "Löschmich", email: "delete@e2e.test", cancelToken: token("b") },
  },
  // Expert cancels it and brings it back
  cancelAction: { id: "0197a000-0000-7000-8000-000000000205", title: "E2E Infostand zum Absagen" },
  // Admin deletes it for good
  deleteAction: { id: "0197a000-0000-7000-8000-000000000206", title: "E2E Aktion zum Löschen" },
  // Its only place is taken: a sign-up fails
  fullAction: {
    id: "0197a000-0000-7000-8000-000000000207",
    title: "E2E Haustür ohne freie Plätze",
    signup: { firstName: "Volle", lastName: "Liste", email: "full@e2e.test", cancelToken: token("c") },
  },
} as const;

/** Names for the IDs in the golden masters */
export const FIXED_IDS: Record<string, string> = {
  [TEAM_MITTE_ID]: "seed-team-1",
  // The team for the whole district, from prisma/seed.ts
  "0197a000-0000-7000-8000-000000000102": "seed-team-district",
  [ACTIONS.publicAction.id]: "e2e-action-public",
  [ACTIONS.unsubscribeAction.id]: "e2e-action-unsubscribe",
  [ACTIONS.editAction.id]: "e2e-action-edit",
  [ACTIONS.deleteSignup.id]: "e2e-action-signup-delete",
  [ACTIONS.cancelAction.id]: "e2e-action-cancel",
  [ACTIONS.deleteAction.id]: "e2e-action-delete",
  [ACTIONS.fullAction.id]: "e2e-action-full",
};
