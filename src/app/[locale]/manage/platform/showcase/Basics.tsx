import BrandLogo from "@/components/BrandLogo";
import FilterIcon, { FILTER_ICONS } from "@/components/FilterIcon";
import NavIcon, { NAV_ICONS } from "@/components/NavIcon";
import Example, { Row } from "./Example";

// Whole class names, because Tailwind only finds those
const COLORS: [name: string, className: string, use: string][] = [
  ["primary", "bg-primary text-white", "Main buttons, headings, active states"],
  ["chrome", "bg-chrome text-white", "Header and footer"],
  ["accent", "bg-accent text-ink", "What a person chose, highlight on chrome. Never text on white"],
  ["cta", "bg-cta text-cta-ink", "Signing up on public pages"],
  ["bar", "bg-bar text-bar-ink", "Bar with the selected actions"],
  ["ink", "bg-ink text-white", "Text"],
  ["muted", "bg-muted text-ink", "Head of a table, quiet surfaces"],
  ["canvas", "bg-canvas text-ink", "Background of the page"],
  ["success", "bg-success text-white", "It worked"],
  ["info", "bg-info text-white", "Good to know"],
  ["warning", "bg-warning text-ink", "Needs attention, never text on white"],
  ["danger", "bg-danger text-white", "Errors, deleting, cancelling"],
  ["highlight", "bg-highlight text-highlight-ink", "Second color of a chart"],
];
const SHADOWS: [name: string, className: string][] = [
  ["shadow-ui-sm", "shadow-ui-sm"],
  ["shadow-ui", "shadow-ui"],
  ["shadow-ui-lg", "shadow-ui-lg"],
  ["shadow-ui-xl", "shadow-ui-xl"],
  ["shadow-ui-brand", "shadow-ui-brand"],
  ["shadow-ui-selected", "shadow-ui-selected"],
  ["shadow-raised", "shadow-raised"],
  ["shadow-well", "shadow-well"],
];
const CORNERS: [name: string, className: string][] = [
  ["rounded-card", "rounded-card"],
  ["rounded-control", "rounded-control"],
  ["rounded-button", "rounded-button"],
  ["rounded-badge", "rounded-badge"],
  ["rounded-chip", "rounded-chip"],
  ["rounded-check", "rounded-check"],
];

export default function Basics() {
  return (
    <>
      <Example title="Colors" use="By role, never by value: bg-primary, text-ink, border-line. Each theme fills in its own.">
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {COLORS.map(([name, className, use]) => (
            <li key={name} className={`rounded-card border-ui border-line p-3 ${className}`}>
              <p className="font-bold">{name}</p>
              <p className="text-sm">{use}</p>
            </li>
          ))}
        </ul>
      </Example>
      <Example title="Type" use="font-headline with case-ui for headings and labels. The title of an internal page is always PageHeader.">
        <p className="font-headline text-3xl font-bold text-primary case-ui">Title of a public page</p>
        <p className="font-headline text-2xl font-bold text-primary case-ui">Title of an internal page</p>
        <p className="font-headline text-lg font-bold text-primary case-ui tracking-ui">Title of a card</p>
        <p className="text-sm font-bold text-ink case-ui tracking-ui">Label of a field</p>
        <p className="text-ink">Text: volunteers sign up for an action in a few steps.</p>
        <p className="text-sm text-gray-600">Hint: a phone number or a Signal name is enough.</p>
      </Example>
      <Example title="Shadows and corners" use="Every surface with a border needs a corner token, even though it is square in one of the themes.">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {SHADOWS.map(([name, className]) => (
            <div key={name} className={`rounded-card border-ui border-line bg-white p-3 text-sm ${className}`}>{name}</div>
          ))}
          {CORNERS.map(([name, className]) => (
            <div key={name} className={`border-ui border-line-strong bg-white px-5 py-3 text-sm ${className}`}>{name}</div>
          ))}
        </div>
      </Example>
      <Example title="NavIcon" use="Icons of the menu, in the color of the text. Always next to a word.">
        <Row>
          {NAV_ICONS.map((name) => (
            <span key={name} className="inline-flex items-center gap-2 text-sm">
              <NavIcon name={name} /> {name}
            </span>
          ))}
        </Row>
      </Example>
      <Example title="FilterIcon" use="Icons of filters and of the types of actions, for Chip and FilterRow. Always next to a word.">
        <Row>
          {FILTER_ICONS.map((name) => (
            <span key={name} className="inline-flex items-center gap-2 text-sm">
              <FilterIcon name={name} className="size-5" /> {name}
            </span>
          ))}
        </Row>
      </Example>
      <Example title="BrandLogo" use="Renders nothing in a theme that writes the name of the chapter as a wordmark.">
        <Row>
          <span className="rounded-card bg-chrome p-3 empty:hidden"><BrandLogo variant="onDark" size={48} /></span>
          <BrandLogo variant="onLight" size={48} />
        </Row>
      </Example>
    </>
  );
}
