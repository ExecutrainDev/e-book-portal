"use client";

import { useRef, useState } from "react";
import { Button } from "@mis/ui/button";
import { Checkbox } from "@mis/ui/checkbox";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { Modal } from "@mis/ui/modal";
import { Textarea } from "@mis/ui/textarea";
import {
  describeRecipient,
  type NotificationRecipient,
  type NotificationTemplate,
} from "./notification-preview-dialog";

const ROLE_OPTIONS = ["admin", "finance", "management", "sales", "trainer"] as const;

export type NotificationTemplateDraft = {
  subject: string;
  content: string;
  isActive: boolean;
  toRecipients: NotificationRecipient[];
  ccRecipients: NotificationRecipient[];
};

function RecipientEditor({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: NotificationRecipient[];
  onChange: (next: NotificationRecipient[]) => void;
  disabled: boolean;
}) {
  const [role, setRole] = useState<string>(ROLE_OPTIONS[0]);
  const [email, setEmail] = useState("");
  const [groupName, setGroupName] = useState("");

  function add(recipient: NotificationRecipient) {
    const key = (item: NotificationRecipient) => `${item.type === "ROLE" ? "ROLE" : "EMAIL"}:${item.value.toLowerCase()}`;
    if (value.some((item) => key(item) === key(recipient))) return;
    onChange([...value, recipient]);
  }

  function addEmail() {
    const trimmed = email.trim();
    if (!trimmed) return;
    const name = groupName.trim();
    add(name ? { type: "GROUP", value: trimmed, label: name } : { type: "EMAIL", value: trimmed });
    setEmail("");
    setGroupName("");
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-gray-600">{label}</span>
      <div className="flex min-h-9 flex-wrap gap-1.5 rounded-xl border border-zinc-200 bg-neutral-50 p-2">
        {value.length === 0 && <span className="px-1 text-sm text-zinc-400">No recipients</span>}
        {value.map((recipient, index) => (
          <span
            key={`${recipient.type}:${recipient.value}`}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white py-0.5 pl-2.5 pr-1 text-xs font-medium text-zinc-700"
          >
            {describeRecipient(recipient)}
            <IconButton
              size="sm"
              icon="cross"
              label={`Remove ${describeRecipient(recipient)}`}
              disabled={disabled}
              onClick={() => onChange(value.filter((_, i) => i !== index))}
            />
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={`${label} role`}
          className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700"
          value={role}
          disabled={disabled}
          onChange={(event) => setRole(event.target.value)}
        >
          {ROLE_OPTIONS.map((item) => (
            <option key={item} value={item}>
              Role: {item}
            </option>
          ))}
        </select>
        <Button variant="ghost" disabled={disabled} onClick={() => add({ type: "ROLE", value: role })}>
          Add role
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label={`${label} email`}
          placeholder="email@domain.com"
          value={email}
          disabled={disabled}
          onChange={(event) => setEmail(event.target.value)}
          containerClassName="min-w-[220px] flex-1"
        />
        <Input
          aria-label={`${label} group name`}
          placeholder="Group name (optional)"
          value={groupName}
          disabled={disabled}
          onChange={(event) => setGroupName(event.target.value)}
          containerClassName="min-w-[160px] flex-1"
        />
        <Button variant="ghost" disabled={disabled || !email.trim()} onClick={addEmail}>
          Add email
        </Button>
      </div>
    </div>
  );
}

export function NotificationEditDialog({
  template,
  onClose,
  onSave,
}: {
  template: NotificationTemplate;
  onClose: () => void;
  onSave: (draft: NotificationTemplateDraft) => Promise<void>;
}) {
  const [subject, setSubject] = useState(template.subject);
  const [content, setContent] = useState(template.bodyPreview);
  const [isActive, setIsActive] = useState(template.status === "ACTIVE");
  const [toRecipients, setToRecipients] = useState(template.toRecipients ?? []);
  const [ccRecipients, setCcRecipients] = useState(template.ccRecipients ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const subjectRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const activeField = useRef<"subject" | "content">("subject");
  const subjectSelection = useRef<[number, number]>([template.subject.length, template.subject.length]);
  const contentSelection = useRef<[number, number]>([template.bodyPreview.length, template.bodyPreview.length]);
  const isPortalActivation = template.triggerKey === "PORTAL_ACCOUNT_ACTIVATION";
  const isRequestFormSubmission = template.triggerKey === "REQUEST_FORM_SUBMITTED";
  const isRequestFormUpdate = template.triggerKey === "REQUEST_FORM_UPDATED";

  function rememberSelection(field: "subject" | "content") {
    const element = field === "subject" ? subjectRef.current : contentRef.current;
    if (!element) return;
    activeField.current = field;
    const selection: [number, number] = [
      element.selectionStart ?? element.value.length,
      element.selectionEnd ?? element.value.length,
    ];
    if (field === "subject") subjectSelection.current = selection;
    else contentSelection.current = selection;
  }

  function insertVariable(tag: string) {
    const field = activeField.current;
    const element = field === "subject" ? subjectRef.current : contentRef.current;
    const value = field === "subject" ? subject : content;
    const [start, end] = field === "subject" ? subjectSelection.current : contentSelection.current;
    const next = `${value.slice(0, start)}${tag}${value.slice(end)}`;
    const caret = start + tag.length;
    if (field === "subject") {
      setSubject(next);
      subjectSelection.current = [caret, caret];
    } else {
      setContent(next);
      contentSelection.current = [caret, caret];
    }
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(caret, caret);
    });
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      await onSave({ subject, content, isActive, toRecipients, ccRecipients });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save template");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      className="flex max-h-[92vh] w-full max-w-[720px] flex-col gap-5 overflow-y-auto p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-medium text-gray-600">Edit Template</h2>
          <p className="mt-1 text-sm text-zinc-500">{template.templateName}</p>
        </div>
        <IconButton label="Close" icon="close" size="sm" disabled={busy} onClick={onClose} />
      </div>

      <Checkbox label="Template active (send notification)" checked={isActive} onChange={setIsActive} />

      {!isPortalActivation && template.channel === "Email" && (
        <>
          <RecipientEditor label="To" value={toRecipients} onChange={setToRecipients} disabled={busy} />
          <RecipientEditor label="CC" value={ccRecipients} onChange={setCcRecipients} disabled={busy} />
        </>
      )}

      <Input
        ref={subjectRef}
        label={template.channel === "In-app" ? "Title *" : "Subject *"}
        value={subject}
        maxLength={150}
        disabled={busy}
        onFocus={() => rememberSelection("subject")}
        onSelect={() => rememberSelection("subject")}
        onClick={() => rememberSelection("subject")}
        onKeyUp={() => rememberSelection("subject")}
        onBlur={() => rememberSelection("subject")}
        onChange={(event) => setSubject(event.target.value)}
      />
      <Textarea
        ref={contentRef}
        label="Body *"
        className="min-h-56 font-sans"
        value={content}
        disabled={busy}
        onFocus={() => rememberSelection("content")}
        onSelect={() => rememberSelection("content")}
        onClick={() => rememberSelection("content")}
        onKeyUp={() => rememberSelection("content")}
        onBlur={() => rememberSelection("content")}
        onChange={(event) => setContent(event.target.value)}
      />

      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">Available Dynamic Tags</span>
        <div className="flex flex-wrap gap-1.5">
          {template.variables.map((tag) => (
            <button
              key={tag}
              type="button"
              className="inline-flex rounded-lg border border-rose-100 bg-[#FFFAFB] px-2.5 py-1 font-mono text-xs font-medium text-rose-600 hover:bg-rose-50 focus:outline-none focus:ring-2 focus:ring-rose-200"
              title={`Insert ${tag}`}
              disabled={busy}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => insertVariable(tag)}
            >
              {tag}
            </button>
          ))}
        </div>
        <p className="text-xs text-zinc-500">
          {isPortalActivation
            ? "Click a variable to insert it at the cursor. Keep {{activation_url}} in the body so users can activate their account."
            : isRequestFormSubmission
              ? "Click a variable to insert it at the cursor. The {{email_subject}} tag selects the subject from the Request Form training type."
            : isRequestFormUpdate
              ? "Click a variable to insert it at the cursor. Keep {{field_changes}} in the body to show the changes."
            : template.channel === "In-app"
              ? "Click a variable to insert it at the cursor."
              : "Click a variable to insert it at the cursor. The body must contain {{request_form_url}} so the email links to the Request Form detail."}
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-3">
        <Button variant="ghost" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={busy} onClick={() => void save()}>
          {busy ? "Saving…" : "Save Template"}
        </Button>
      </div>
    </Modal>
  );
}
