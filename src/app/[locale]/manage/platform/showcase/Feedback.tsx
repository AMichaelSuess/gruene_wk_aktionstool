"use client";

import { useState } from "react";
import LoadError from "@/components/LoadError";
import Button from "@/components/ui/Button";
import Dialog, { DialogActions } from "@/components/ui/Dialog";
import LoadingText from "@/components/ui/LoadingText";
import Notice from "@/components/ui/Notice";
import { toast } from "@/components/ui/Toaster";
import Example, { Row } from "./Example";

export default function Feedback() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Example title="Toaster" use="The result of a click: something in a list, a saved form or setting. Errors in a form stay at the form.">
        <Row>
          <Button variant="outline" onClick={() => toast.success("The action has been cancelled.")}>Success</Button>
          <Button variant="outline" onClick={() => toast.info("The import takes a moment.")}>Info</Button>
          <Button variant="outline" onClick={() => toast.warning("Saved, but not on the map.", { description: "The address was not found." })}>Warning</Button>
          <Button variant="outline" onClick={() => toast.error("The team could not be deleted.")}>Error</Button>
        </Row>
      </Example>
      <Example title="Notice" use="A message that stays on the page. neutral for an explanation that needs no attention.">
        <Notice title="Neutral">You can also sign up without an account.</Notice>
        <Notice variant="info" title="Info">Please choose your own password first.</Notice>
        <Notice variant="success" title="Success">All settings are complete.</Notice>
        <Notice variant="warning" title="Warning">Two actions have no place on the map.</Notice>
        <Notice variant="danger" title="Danger">One of the signups did not work.</Notice>
        <Notice variant="info">Without a title</Notice>
      </Example>
      <Example title="Dialog and DialogActions" use="Before something that can't be undone. The button names what happens, the way out comes first.">
        <Row>
          <Button variant="danger" onClick={() => setOpen(true)}>Delete team</Button>
        </Row>
        <Dialog open={open} onClose={() => setOpen(false)} title="Delete the team?">
          <p className="mb-6 text-gray-700">This can&apos;t be undone.</p>
          <DialogActions>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => setOpen(false)}>Delete team</Button>
          </DialogActions>
        </Dialog>
      </Example>
      <Example title="LoadingText" use="In place of content that is still loading.">
        <LoadingText>Fetching the teams…</LoadingText>
      </Example>
      <Example title="LoadError" use="In place of a list that could not be loaded.">
        <LoadError onRetry={() => toast.info("Trying again.")} />
      </Example>
    </>
  );
}
