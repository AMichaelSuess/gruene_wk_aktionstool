"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import ButtonLink from "@/components/ui/ButtonLink";
import Chip from "@/components/ui/Chip";
import ChoiceGroup from "@/components/ui/ChoiceGroup";
import FilterRow from "@/components/ui/FilterRow";
import ListFilter from "@/components/ui/ListFilter";
import SegmentedControl from "@/components/ui/SegmentedControl";
import TextButton from "@/components/ui/TextButton";
import TextLink from "@/components/ui/TextLink";
import Example, { Row } from "./Example";

const TYPES = [["Canvassing", "door"], ["Flyers", "flyer"], ["Info stand", "stand"]] as const;
const HERE = "/manage/platform/showcase";

export default function Actions() {
  const [types, setTypes] = useState<string[]>(["Flyers"]);
  const [view, setView] = useState("list");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [size, setSize] = useState("normal");
  const toggle = (type: string) => setTypes((all) => (all.includes(type) ? all.filter((t) => t !== type) : [...all, type]));

  return (
    <>
      <Example title="Button" use="One primary button per form or page. danger only for what deletes or cancels, cta only for signing up.">
        <Row>
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="action">Action</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="cta">Call to action</Button>
        </Row>
        <Row>
          <Button size="sm">Small</Button>
          <Button>Medium</Button>
          <Button size="lg">Large</Button>
        </Row>
        <Row>
          <Button disabled>Disabled</Button>
          <Button loading>Saving</Button>
        </Row>
      </Example>
      <Example title="ButtonLink" use="Leads to a page or a download and looks like a Button. Never a Button inside of a link.">
        <Row>
          <ButtonLink href={HERE}>Primary link</ButtonLink>
          <ButtonLink href={HERE} variant="outline" size="sm">Outline link</ButtonLink>
        </Row>
      </Example>
      <Example title="TextLink and TextButton" use="TextLink within a text, strong when it stands alone. TextButton for a minor action next to a title.">
        <p>
          More about this in the <TextLink href="/privacy">privacy policy</TextLink>.
        </p>
        <Row>
          <TextLink href={HERE} strong>Back to the overview</TextLink>
          <TextButton onClick={() => setTypes([])}>Reset the filter below</TextButton>
        </Row>
      </Example>
      <Example title="FilterRow and Chip" use="For a few options that should all be visible, several at a time. Looks unlike a Button, because it only narrows a list. An icon turns into the check mark. Small on the public page.">
        <FilterRow label="Type" icon="tag">
          <Chip all active={types.length === 0} onClick={() => setTypes([])}>All</Chip>
          {TYPES.map(([type, icon]) => (
            <Chip key={type} icon={icon} active={types.includes(type)} onClick={() => toggle(type)}>{type}</Chip>
          ))}
        </FilterRow>
        <FilterRow label="Type, small" icon="tag" size="sm">
          {TYPES.map(([type, icon]) => (
            <Chip key={type} size="sm" icon={icon} active={types.includes(type)} onClick={() => toggle(type)}>{type}</Chip>
          ))}
          <Chip size="sm" title="Name of the district" active={false} onClick={() => undefined}>1</Chip>
        </FilterRow>
      </Example>
      <Example title="ListFilter" use="Search and dropdowns above a long list, e.g. the users. Marks what is set. Takes the same space however many options there are.">
        <ListFilter
          search={{ id: "showcase-search", label: "Search name, email or team", value: search, onChange: setSearch }}
          selects={[
            {
              id: "showcase-role",
              label: "Role",
              all: "All roles",
              options: [{ value: "expert", label: "Expert" }, { value: "admin", label: "Admin" }],
              value: role,
              onChange: setRole,
            },
          ]}
        />
      </Example>
      <Example title="SegmentedControl" use="Switches between views of the same content.">
        <Row>
          <SegmentedControl
            label="View"
            options={[{ value: "list", label: "List", icon: "list" }, { value: "map", label: "Map", icon: "map" }]}
            value={view}
            onChange={setView}
          />
        </Row>
      </Example>
      <Example title="ChoiceGroup" use="A setting with a few options, saved with the click. With many options, use a Select in a form.">
        <ChoiceGroup
          label="Text size"
          options={[{ value: "normal", label: "Normal" }, { value: "large", label: "Large" }]}
          value={size}
          onChange={setSize}
        />
        <ChoiceGroup
          label="Text size, disabled"
          options={[{ value: "normal", label: "Normal" }, { value: "large", label: "Large" }]}
          value={size}
          onChange={setSize}
          disabled
        />
      </Example>
    </>
  );
}
