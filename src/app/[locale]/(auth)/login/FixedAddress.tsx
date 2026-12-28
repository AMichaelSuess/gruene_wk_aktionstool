/** The address next to a password field: text, because it can't be changed here */
export default function FixedAddress({ label, email }: { label: string; email: string }) {
  return (
    <>
      <p className="text-ink">
        {label} <strong className="block wrap-anywhere">{email}</strong>
      </p>
      {/* Only for password managers, so they know whose password it is */}
      <input
        type="email"
        name="username"
        value={email}
        readOnly
        autoComplete="username"
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
      />
    </>
  );
}
