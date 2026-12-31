"use client";

import { useState, type FormEvent } from "react";
import Button from "@/components/ui/Button";
import Checkbox from "@/components/ui/Checkbox";
import FieldError from "@/components/ui/FieldError";
import FieldGroup from "@/components/ui/FieldGroup";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import { toast } from "@/components/ui/Toaster";
import Example, { Row } from "./Example";

const TEAMS = ["Team North", "Team South", "Climate team"];
const ROLES = [{ value: "EXPERT", label: "Expert" }, { value: "ADMIN", label: "Admin" }];

export default function Forms() {
  const [teams, setTeams] = useState(["Team North"]);
  const toggle = (team: string) => setTeams((all) => (all.includes(team) ? all.filter((t) => t !== team) : [...all, team]));

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    toast.success("Your details have been saved.");
  }

  return (
    <>
      <Example title="Input, Select, Textarea" use="Always with a label. A hint next to it says what is optional. compact is for a filter bar.">
        <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
          <Input id="showcase-input" label="First name" defaultValue="Kim" />
          <Input id="showcase-hint" label="Phone number" hint="optional" placeholder="0170 1234567" />
          <Select id="showcase-select" label="Role" options={ROLES} placeholder="Please choose" />
          <Input id="showcase-disabled" label="Disabled" defaultValue="Cannot be changed" disabled />
        </div>
        <Textarea id="showcase-textarea" label="Description" defaultValue="We meet at the entrance of the park." />
        <Row>
          <Input id="showcase-compact" type="date" aria-label="From" compact />
        </Row>
      </Example>
      <Example title="Checkbox and FieldGroup" use="A real checkbox in the look of the theme. Several that belong together get their label from a FieldGroup.">
        <FieldGroup label="Teams" hint="An action can belong to several teams.">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {TEAMS.map((team) => (
              <Checkbox key={team} label={team} checked={teams.includes(team)} onChange={() => toggle(team)} />
            ))}
          </div>
        </FieldGroup>
        <Checkbox label="Trust this browser" hint="Only on your own device." defaultChecked />
        <Checkbox label="Disabled" disabled />
        <Row>
          <Checkbox aria-label="Without a visible label, large" size="lg" defaultChecked />
        </Row>
      </Example>
      <Example title="Errors" use="FieldError below its field: the fields show it by themselves. FormError above the button. Never as a toast.">
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
          <Input id="showcase-error" label="Email" defaultValue="kim@" error="Please enter a valid email address" />
          <Select id="showcase-select-error" label="District" options={[]} placeholder="Please choose" error="Please choose something" />
        </div>
        <Checkbox label="I agree" error="Please tick this box" />
        <FieldError>FieldError by itself, for a field of your own</FieldError>
        <FormError>The action could not be saved. Please try again.</FormError>
      </Example>
      <Example title="A whole form" use="Send it empty to see the errors, and with a name to see the toast.">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input id="showcase-form-name" label="Name of the team" required minLength={2} />
          <Checkbox label="I have read the notes" required />
          <Row>
            <Button type="submit">Save</Button>
            <Button type="reset" variant="ghost">Cancel</Button>
          </Row>
        </form>
      </Example>
    </>
  );
}
