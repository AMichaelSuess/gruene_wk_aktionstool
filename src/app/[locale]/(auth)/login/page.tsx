"use client";

import { useLocale, useTranslations } from "next-intl";
import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useErrorText } from "@/components/useErrorText";
import Button from "@/components/ui/Button";
import FormError from "@/components/ui/FormError";
import Input from "@/components/ui/Input";
import { readJson, type ErrorBody, type LoginStep } from "@/lib/api";
import { LOGIN_LINK_MINUTES } from "@/lib/login-link-config";
import LoginCard, { LinkLoading } from "./LoginCard";
import PasswordForm from "./PasswordForm";

// After a password change you land here logged out (all sessions end), and
// after deleting your account
function Notice() {
  const t = useTranslations("login.notice");
  const searchParams = useSearchParams();
  if (searchParams.has("accountDeleted")) {
    return (
      <p role="status" className="mb-4 text-sm font-bold text-success">
        {t("accountDeleted")}
      </p>
    );
  }
  if (!searchParams.has("passwordChanged")) return null;
  return (
    <p className="mb-4 text-sm font-bold text-success">
      {t("passwordChanged")}
    </p>
  );
}

function LoginSteps() {
  const locale = useLocale();
  const t = useTranslations("login");
  const common = useTranslations("common");
  const shared = useTranslations("shared");
  const { apiErrorText } = useErrorText();
  const [step, setStep] = useState<"email" | LoginStep["step"]>("email");
  const [needsConsent, setNeedsConsent] = useState(false);
  const [email, setEmail] = useState(useSearchParams().get("email") ?? "");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/login-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, locale }),
      });
      if (res.ok) {
        const next = await readJson<LoginStep>(res);
        setNeedsConsent(next.step === "password" && next.needsConsent);
        setStep(next.step);
      } else {
        const data = await readJson<ErrorBody>(res).catch((): ErrorBody => ({}));
        setError(apiErrorText(data, common("error")));
      }
    } catch {
      setError(common("error"));
    }
    setLoading(false);
  }

  const otherAddress = (
    <Button variant="secondary" className="mt-6 w-full" onClick={() => setStep("email")}>
      {t("address.other")}
    </Button>
  );

  if (step === "checkEmail") {
    return (
      <LoginCard title={t("checkEmail.title")}>
        <div role="status" className="space-y-4 text-ink">
          <p>
            {t("checkEmail.sent")}
          </p>
          <p className="font-bold break-words">{email.trim()}</p>
          <p>{t("checkEmail.valid", { minutes: LOGIN_LINK_MINUTES })}</p>
        </div>
        <div className="mt-6 border-t-ui border-line pt-4 text-sm text-gray-600">
          <p className="font-bold">{t("checkEmail.nothing")}</p>
          <ul className="mt-1 list-disc pl-5 space-y-1">
            <li>{t("checkEmail.wait")}</li>
            <li>{t("checkEmail.spelling")}</li>
            <li>{t("checkEmail.staff")}</li>
          </ul>
        </div>
        {otherAddress}
      </LoginCard>
    );
  }

  if (step === "password") {
    return (
      <LoginCard title={t("enterPassword")}>
        <p className="mb-4 text-ink">{t("password.trusted")}</p>
        <PasswordForm email={email.trim()} needsConsent={needsConsent} />
        {otherAddress}
      </LoginCard>
    );
  }

  return (
    <LoginCard title={t("title")}>
      <Notice />
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-ink">
          {t("address.intro")}
        </p>
        <Input
          label={shared("email")}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="username"
        />
        {error && <FormError>{error}</FormError>}
        <Button type="submit" loading={loading} className="w-full">
          {t("continue")}
        </Button>
      </form>
    </LoginCard>
  );
}

// `?email=…` fills in the address, e.g. for the link in the confirmation email
export default function LoginPage() {
  return (
    <Suspense fallback={<LinkLoading />}>
      <LoginSteps />
    </Suspense>
  );
}
