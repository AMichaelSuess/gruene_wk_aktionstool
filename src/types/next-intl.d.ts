import type { Locale } from "@/i18n/locales";
import type { Messages } from "@/i18n/messages";

// A key that is not in messages/en.json is a compile error
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: Messages;
  }
}
