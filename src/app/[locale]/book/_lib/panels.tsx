import { Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { Notice } from "@/components/booking/Notice";
import { ButtonLink } from "@/components/ui/Button";
import { MobileBottomBar } from "@/components/ui/MobileBottomBar";

const mail = <Mail aria-hidden="true" className="size-6" strokeWidth={1.75} />;

/** The hold already became a booking. `emails`: the site sends emails (src/email/transport.ts sendsEmail). */
export function UsedPanel({ emails }: { emails: boolean }) {
  const t = useTranslations("booking.screens.used");
  return (
    <Notice icon={mail} title={t("title")} testId="screen-used">
      <p>{t(emails ? "body" : "demoBody")}</p>
    </Notice>
  );
}

/** For a booking this browser did not make (or that does not exist): the email has the details. */
export function CheckEmailPanel({ emails }: { emails: boolean }) {
  const t = useTranslations("booking");
  return (
    <>
      <Notice
        icon={mail}
        level={1}
        title={t(emails ? "checkEmail.title" : "checkEmail.demoTitle")}
        testId="check-email"
        actions={
          <ButtonLink href="/" variant="secondary" className="hidden md:inline-flex">
            {t("confirmation.home")}
          </ButtonLink>
        }
      >
        <p>{t(emails ? "checkEmail.body" : "checkEmail.demoBody")}</p>
      </Notice>
      <HomeBar />
    </>
  );
}

/** After booking, the phone bar leads home instead of to another booking. */
export function HomeBar() {
  const t = useTranslations("booking.confirmation");
  return (
    <MobileBottomBar>
      <ButtonLink href="/" variant="secondary" className="flex-1">
        {t("home")}
      </ButtonLink>
    </MobileBottomBar>
  );
}
