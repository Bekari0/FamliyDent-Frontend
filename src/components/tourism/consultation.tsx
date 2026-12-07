import { Button, Field, IconButton, Input, RevealHeading, Select, Text, Textarea } from "@/ui-kit";
import { ArrowRight, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { tourismInput } from "@familydent/contracts/applications";
import { ApiError, createTourismConsultation } from "../../lib/api";
import type { Service } from "@familydent/contracts/content-types";
import { showFieldErrors } from "../../lib/form-feedback";

export function ConsultationForm({
  idPrefix,
  className = "",
  services,
  servicesLoading,
}: {
  idPrefix: string;
  className?: string;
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
  const fieldId = (name: string) => `${idPrefix}-${generatedId}-${name}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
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
      await createTourismConsultation(parsed.data);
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
      className={`grid gap-5 ${className}`}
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
      <div className="grid grid-cols-1 gap-[0.55rem] tablet:grid-cols-[1fr_1fr] tablet:gap-4">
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
      <div className="grid grid-cols-1 gap-[0.55rem] tablet:grid-cols-[1fr_1fr] tablet:gap-4">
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
      <Button variant="secondary" type="submit" disabled={status === "loading" || !services.length}>
        {status === "loading" ? "Отправляем…" : "Отправить запрос"}{" "}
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
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="tourism-dialog max-h-[90svh] w-[min(43rem,calc(100%-2rem))] overflow-y-auto overscroll-contain rounded-xl border-0 bg-paper-2 p-0 text-ink shadow-(--shadow-card)"
      aria-labelledby="tourism-dialog-title"
      onClose={onClose}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex justify-between gap-8 px-5 pt-5 tablet:px-8 tablet:pt-8">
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
      <Text variant="body" className="px-5 text-muted tablet:px-8">
        Координатор уточнит детали и поможет подготовить материалы для врача.
      </Text>
      <ConsultationForm
        idPrefix="dialog"
        className="px-5 pt-4 pb-6 tablet:px-8 tablet:pb-8"
        services={services}
        servicesLoading={servicesLoading}
      />
    </dialog>
  );
}
