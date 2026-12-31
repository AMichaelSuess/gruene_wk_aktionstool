// Line icons for the sidebar. They take on the text color (currentColor), so
// they are readable on every background and in every theme; emojis have fixed
// colors and vanish, e.g. purple on a dark green background.

export type NavIconName =
  | "actions"
  | "statistics"
  | "teams"
  | "users"
  | "chapters"
  | "switch"
  | "account"
  | "signups"
  | "logout"
  | "public"
  | "internal"
  | "showcase";

const paths: Record<NavIconName, React.ReactNode> = {
  actions: (
    <>
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <path d="M9 12h6M9 16h6" />
    </>
  ),
  statistics: (
    <>
      <path d="M3 3v18h18" />
      <path d="M8 17v-5M13 17V7M18 17v-8" />
    </>
  ),
  teams: (
    <>
      <circle cx="9" cy="8" r="4" />
      <path d="M2 21v-1a6 6 0 0 1 12 0v1" />
      <path d="M16 4a4 4 0 0 1 0 8M22 21v-1a6 6 0 0 0-4-5.7" />
    </>
  ),
  users: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-1a8 8 0 0 1 16 0v1" />
    </>
  ),
  // Buildings
  chapters: (
    <>
      <path d="M3 21V7l7-4v18M10 9h11v12M2 21h20" />
      <path d="M6 9v.01M6 13v.01M6 17v.01M14 13h3M14 17h3" />
    </>
  ),
  // Arrows in both directions
  switch: <path d="M4 8h16l-4-4M20 16H4l4 4" />,
  account: (
    <>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="10" r="3" />
      <path d="M6.2 18.5a7 7 0 0 1 11.6 0" />
    </>
  ),
  // Calendar with a check mark
  signups: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4" />
    </>
  ),
  logout: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5M21 12H9" />
    </>
  ),
  public: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20M12 2a15 15 0 0 1 0 20a15 15 0 0 1 0-20" />
    </>
  ),
  // Counterpart to "abmelden": arrow into the door
  internal: (
    <>
      <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
      <path d="m10 17 5-5-5-5M15 12H3" />
    </>
  ),
  // Building blocks
  showcase: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
      <circle cx="17.5" cy="6.5" r="3.5" />
    </>
  ),
};

export const NAV_ICONS = Object.keys(paths) as NavIconName[];

export default function NavIcon({ name }: { name: NavIconName }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="w-5 h-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
