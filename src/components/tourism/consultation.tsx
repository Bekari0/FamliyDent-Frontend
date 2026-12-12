import { Button, Dialog, Field, IconButton, Input, RevealHeading, Select, Text, Textarea } from "@/ui-kit";
import { ArrowRight, X } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { tourismInput } from "@familydent/contracts/applications";
import { ApiError, createTourismConsultation } from "../../lib/api";
import type { Service } from "@familydent/contracts/content-types";
import { showFieldErrors } from "../../lib/form-feedback";
import { ApplicationAttemptNotice, useApplicationAttempt } from "../shared/application-attempt";

export function ConsultationForm({
  idPrefix,
  services,
  servicesLoading,
}: {
  idPrefix: string;
  services: Service[];
  servicesLoading: boolean;
}) {
  const generatedId = useId();
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "request-failed"
  >("idle");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState("");
  const submitting = useRef(false);
  const attempt = useApplicationAttempt("tourism_consultation");
  const fieldId = (name: string) => `${idPrefix}-${generatedId}-${name}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || attempt.blocked) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const parsed = tourismInput.safeParse({ ...values, service: values.service ?? "" });
    setStatus("idle");
    setRequestError("");
    if (!parsed.success) {
      showFieldErrors(form, parsed.error, setErrors);
      return;
    }
    setErrors({});
    submitting.current = true;
    setStatus("loading");
    try {
      await createTourismConsultation(parsed.data, attempt.retry);
      form.reset();
      setStatus("success");
    } catch (error) {
      setRequestError(error instanceof ApiError ? error.message : "Попробуйте ещё раз.");
      setStatus("request-failed");
    } finally {
      submitting.current = false;
    }
  }

  return (
    <form
      method="post"
      inert={typeof document === "undefined"}
      onSubmit={submit}
      className="grid gap-5"
      noValidate
      aria-label="Заявка на консультацию"
      aria-busy={status === "loading"}
    >
      <Field id={fieldId("name")} label="Ваше имя" error={errors.name} required>
        <Input
          name="name"
          readOnly={status === "loading"}
          autoComplete="name"
          placeholder="Как к вам обращаться"
        />
      </Field>
      <div className="grid grid-cols-1 gap-2 tablet:grid-cols-2 tablet:gap-4">
        <Field
          id={fieldId("email")}
          label="Email"
          error={errors.email}
          required
        >
          <Input
            name="email"
            readOnly={status === "loading"}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="name@example.com"
          />
        </Field>
        <Field
          id={fieldId("phone")}
          label="Номер телефона"
          error={errors.phone}
          required
        >
          <Input
            name="phone"
            readOnly={status === "loading"}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+992 00 000 00 00"
          />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-2 tablet:grid-cols-2 tablet:gap-4">
        <Field id={fieldId("telegram")} label="Telegram" hint="Необязательно" error={errors.telegram}>
          <Input name="telegram" autoComplete="off" placeholder="@username" readOnly={status === "loading"} />
        </Field>
        <Field
          id={fieldId("country")}
          label="Страна"
          error={errors.country}
          required
        >
          <Input
            name="country"
            readOnly={status === "loading"}
            autoComplete="country-name"
            placeholder="Откуда вы"
          />
        </Field>
      </div>
      <Field
        id={fieldId("service")}
        label="Направление"
        error={errors.service}
        hint={servicesLoading ? "Загружаем направления…" :
          services.length === 0 ? "Направления сейчас недоступны." : undefined}
        required
      >
        <Select name="service" defaultValue="" disabled={status === "loading"}>
          <option value="" disabled>
            Выберите услугу
          </option>
          {services.map((service) => (
            <option key={service.id} value={service.slug}>
              {service.title}
            </option>
          ))}
        </Select>
      </Field>
      <Field id={fieldId("message")} label="Комментарий" hint="Необязательно" error={errors.message}>
        <Textarea
          name="message"
          readOnly={status === "loading"}
          rows={3}
          placeholder="Коротко опишите ситуацию"
        />
      </Field>
      <ApplicationAttemptNotice kind="tourism_consultation" status={attempt.status} onDiscard={() => setStatus("idle")} />
      <Button variant="secondary" type="submit"
        disabled={status === "loading" || attempt.blocked || !services.length}>
        {status === "loading" ? "Отправляем…" : attempt.submitLabel ?? "Отправить запрос"}{" "}
        <ArrowRight aria-hidden="true" />
      </Button>
      <Text variant="caption" className="text-center text-muted">
        <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          Политика конфиденциальности
        </a>
      </Text>
      <div className="type-body-sm min-h-[2.4rem] text-error-ink" role="status" aria-live="polite">
        {status === "success" && (
          <>Запрос принят. Координатор Family Dent свяжется с вами.</>
        )}
        {status === "request-failed" && (
          <>
            Не удалось отправить запрос. {requestError} Позвоните по номеру{" "}
            <a className="type-body-sm" href="tel:+992446606600">+992 446 60 66 00</a>.
          </>
        )}
      </div>
    </form>
  );
}

export function ConsultationDialog({
  open,
  onClose,
  services,
  servicesLoading,
}: {
  open: boolean;
  onClose: () => void;
  services: Service[];
  servicesLoading: boolean;
}) {
  return (
    <Dialog
      label="Расскажите о задаче"
      open={open}
      onClose={onClose}
      className="max-h-[90svh] max-w-172 rounded-xl border-0 p-5 pb-6 shadow-card backdrop:bg-ink/80 backdrop:backdrop-filter-none tablet:p-8"
    >
      <div className="flex items-start justify-between gap-8">
        <div>
          <Text
            variant="overline"
            className="uppercase text-trust"
          >
            Персональная консультация
          </Text>
          <RevealHeading level={2} id="tourism-dialog-title" className="mt-3">
            Расскажите о задаче
          </RevealHeading>
        </div>
        <IconButton onClick={onClose} aria-label="Закрыть форму">
          <X aria-hidden="true" />
        </IconButton>
      </div>
      <Text variant="body" className="mb-4 text-muted">
        Координатор уточнит детали и поможет подготовить материалы для врача.
      </Text>
      <ConsultationForm
        idPrefix="dialog"
        services={services}
        servicesLoading={servicesLoading}
      />
    </Dialog>
  );
}
