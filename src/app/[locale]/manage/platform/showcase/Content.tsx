"use client";

import { useState } from "react";
import ActionCard from "@/components/ActionCard";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Card, { CardHeader, CardTitle } from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";
import Table, { TableHeading, TableRow } from "@/components/ui/Table";
import Tag from "@/components/ui/Tag";
import Example, { Row } from "./Example";

const ACTION = {
  id: "showcase",
  title: "Info stand at the market",
  description: "We talk to people about the new cycle path.",
  date: "2027-03-06",
  startTime: "10:00",
  endTime: "13:00",
  address: "Market square 1",
  district: null,
  category: "INFO_STAND",
  contactName: "Kim",
  maxParticipants: 6,
  status: "ACTIVE" as const,
  _count: { signups: 2 },
};
const FULL = { ...ACTION, id: "showcase-full", title: "Flyers at the station", category: "FLYERING", status: "CHANGED" as const, _count: { signups: 6 } };
const SELECTED = ["Info stand at the market", "Flyers at the station"];
const PEOPLE: [name: string, email: string, active: boolean][] = [
  ["Kim", "kim@example.org", true],
  ["Alex", "alex@example.org", false],
];

export default function Content() {
  const [selected, setSelected] = useState(true);
  const [tags, setTags] = useState(SELECTED);
  const head = (
    <>
      <TableHeading>Name</TableHeading>
      <TableHeading>Email</TableHeading>
      <TableHeading align="right">Status</TableHeading>
    </>
  );
  const badge = (active: boolean) => <Badge variant={active ? "success" : "danger"}>{active ? "Active" : "Inactive"}</Badge>;

  return (
    <>
      <Example title="Card" use="sm for entries of a list, md for forms, lg for a page that is one card. A clickable card is always interactive.">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Card size="sm">Small</Card>
          <Card>Medium</Card>
          <Card size="lg" elevation="raised">Large, raised: login</Card>
          <Card size="lg" elevation="brand">Large, brand: result on a public page</Card>
          <Card size="sm" interactive>Interactive</Card>
          <Card size="sm" selected>Selected</Card>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>CardTitle</CardTitle>
          </CardHeader>
          Content below a CardHeader
        </Card>
      </Example>
      <Example title="ActionCard" use="An action on the public page. Can't be selected when it is full.">
        <ActionCard action={ACTION} selected={selected} onToggle={() => setSelected(!selected)} />
        <ActionCard action={FULL} selected={false} onToggle={() => undefined} />
      </Example>
      <Example title="Badge" use="A short state or type, never clickable. Color alone never carries the meaning.">
        <Row>
          <Badge>Default</Badge>
          <Badge variant="success">Success</Badge>
          <Badge variant="info">Info</Badge>
          <Badge variant="warning">Warning</Badge>
          <Badge variant="danger">Danger</Badge>
          <Badge variant="ink">Ink</Badge>
        </Row>
      </Example>
      <Example title="Tag" use="Something the person selected, with or without a way to remove it.">
        <Row>
          {tags.map((tag) => (
            <Tag key={tag} onRemove={() => setTags(tags.filter((t) => t !== tag))} removeLabel={`Remove ${tag}`}>{tag}</Tag>
          ))}
          <Tag>Without removing</Tag>
          {tags.length < SELECTED.length && <Button size="sm" variant="ghost" onClick={() => setTags(SELECTED)}>Bring back</Button>}
        </Row>
      </Example>
      <Example title="Table" use="For wide screens. Below that, show the same entries as cards. embedded in a Card, compact with many columns.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:hidden">
          {PEOPLE.map(([name, email, active]) => (
            <Card key={name} size="sm">
              <p className="font-medium">{name}</p>
              <p className="mb-2 break-all text-sm text-gray-700">{email}</p>
              {badge(active)}
            </Card>
          ))}
        </div>
        <Table head={head} className="hidden xl:block">
          {PEOPLE.map(([name, email, active]) => (
            <TableRow key={name}>
              <td className="font-medium">{name}</td>
              <td>{email}</td>
              <td className="text-right">{badge(active)}</td>
            </TableRow>
          ))}
        </Table>
        <Table head={head} embedded compact className="hidden xl:block">
          {PEOPLE.map(([name, email, active]) => (
            <TableRow key={name} tone={active ? "success" : "danger"}>
              <td>{name}</td>
              <td>{email}</td>
              <td className="text-right">{badge(active)}</td>
            </TableRow>
          ))}
        </Table>
      </Example>
      <Example title="EmptyState" use="In place of a list with nothing in it. Says what to do next, if there is something.">
        <EmptyState title="No actions yet" text="Create the first one, and it shows up here." action={<Button>New action</Button>} />
      </Example>
    </>
  );
}
