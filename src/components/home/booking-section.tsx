import {
  Button,
  Container,
  Field,
  Heading,
  Input,
  Reveal,
  Select,
  Text,
} from "@/ui-kit";
import {
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { ApiError, applicationTime, createBooking } from "../../lib/api";
import { bookingInput, clinicDate } from "@familydent/contracts/applications";
import { showFieldErrors } from "../../lib/form-feedback";
import { ApplicationAttemptNotice, useApplicationAttempt } from "../shared/application-attempt";

const initialForm = {
  name: "", phone: "", service: "Первичный осмотр и 3D-диагностика", date: "",
};

export function BookingSection() {
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formData, setFormData] = useState(initialForm);
  const [minimumDate, setMinimumDate] = useState<string>();
  const refreshMinimumDate = async () => {
    const now = await applicationTime();
    setMinimumDate(now && clinicDate(now));
  };
  useEffect(() => { void refreshMinimumDate(); }, []);
  const attempt = useApplicationAttempt("booking");
  const submitting = useRef(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting.current || attempt.blocked) return;
    const form = e.currentTarget;
    setSubmitError("");
    const parsed = bookingInput.safeParse({
      name: formData.name, phone: formData.phone, service: formData.service || undefined,
      preferredDate: formData.date || undefined,
    });
    if (!parsed.success) {
      showFieldErrors(form, parsed.error, setErrors);
      return;
    }
    setErrors({});
    submitting.current = true;
    setIsSubmitting(true);
    try {
      await createBooking({
        ...parsed.data,
        preferredDate: formData.date || undefined,
      }, attempt.retry);
      setFormData(initialForm);
      setSubmitted(true);
    } catch (error) {
      if (error instanceof ApiError && error.code === "VISIT_DATE_IN_PAST") {
        void refreshMinimumDate();
        showFieldErrors(form, { issues: [{ path: ["preferredDate"], message: error.message }] }, setErrors);
      } else
        setSubmitError("Не удалось отправить заявку. " +
          (error instanceof ApiError ? error.message : "Попробуйте ещё раз или позвоните нам."));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <section
      id="booking"
      className="relative w-full scroll-mt-24 overflow-hidden border-b border-rule bg-paper-2 section-space text-ink"
    >
      <Container>
        <Reveal
          className="grid grid-cols-1 overflow-hidden rounded-3xl border border-rule bg-surface shadow-card desktop:grid-cols-12"
          data-ui-scheme="default"
        >
          {/* Left Column: Dark Info & Benefits */}
          <div
            className="flex min-w-0 flex-col justify-between bg-[image:radial-gradient(circle_at_top_left,color-mix(in_oklch,var(--color-accent)_10%,transparent),transparent_45%),var(--gradient-dark)] p-6 text-paper sm:p-10 desktop:col-span-5 desktop:p-12"
            data-ui-scheme="inverse"
          >
            <div>
              <div className="type-caption inline-flex items-center px-3.5 py-1.5 rounded-full bg-surface/10 text-accent-2 border border-on-dark/15 mb-6 max-w-full backdrop-blur-sm">
                <span className="wrap-anywhere">Быстрая запись • Без очередей</span>
              </div>

              <Heading level={2} className="text-paper mb-4">
                Запишитесь на консультацию и 3D-диагностику
              </Heading>

              <Text variant="body-sm" className="text-paper/80 mb-8 max-w-md">
                Оставьте заявку за 30 секунд. Мы свяжемся с вами, ответим на
                вопросы и подберём удобное время приёма.
              </Text>

              {/* Clinic Advantages List */}
              <div className="flex flex-col gap-4 mb-8">
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-lg bg-accent/20 border border-accent/30 text-brand-text flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <span className="type-caption text-paper/90">
                    Бесплатный первичный осмотр и подробный план лечения
                  </span>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-lg bg-accent/20 border border-accent/30 text-brand-text flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <span className="type-caption text-paper/90">
                    Прозрачная стоимость без скрытых платежей
                  </span>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-lg bg-accent/20 border border-accent/30 text-brand-text flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <span className="type-caption text-paper/90">
                    Персональный куратор от первого визита до результата
                  </span>
                </div>
              </div>
            </div>

            {/* Direct Contact Cards */}
            <div className="type-caption relative z-10 pt-6 border-t border-on-dark/15 flex flex-col gap-3 text-paper/80 mt-auto">
              <a
                href="tel:+992446606600"
                className="type-body-sm inline-flex items-center gap-3 text-paper hover:text-brand-text transition-colors group"
              >
                <div className="w-8 h-8 rounded-full bg-accent/20 text-brand-text flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Phone className="w-4 h-4" />
                </div>
                <span>+992 446 60 66 00</span>
              </a>
              <div className="flex items-start gap-3 text-paper/75">
                <MapPin className="w-4 h-4 text-brand-text shrink-0 mt-0.5" />
                <div className="flex flex-col gap-0.5">
                  <span>Улица Айни, 45</span>
                  <span>Улица Немат Карабаева, 29</span>
                </div>
              </div>
              <div className="flex items-center gap-3 text-paper/75">
                <Clock className="w-4 h-4 text-brand-text shrink-0" />
                <span>Пн-Сб: 08:00 – 20:00</span>
              </div>
            </div>
          </div>

          {/* Right Column: Clean Light Form */}
          <div
            className="flex min-w-0 flex-col justify-center bg-surface p-6 text-ink sm:p-10 desktop:col-span-7 desktop:p-12"
            data-ui-scheme="default"
          >
            {submitted ? (
              <div className="text-center py-12 px-4 flex flex-col items-center justify-center">
                <div className="w-16 h-16 rounded-2xl bg-accent/20 text-brand-text flex items-center justify-center mb-5 shadow-sm">
                  <ShieldCheck className="w-8 h-8" />
                </div>
                <Heading level={3} className="text-ink mb-3" role="status">
                  Заявка успешно отправлена!
                </Heading>
                <Text variant="body-sm" className="text-muted max-w-md mb-8">
                  Спасибо за обращение. Мы свяжемся с вами, чтобы согласовать и
                  подтвердить время записи.
                </Text>
                <Button variant="secondary" className="px-7 py-3.5 shadow-md hover:bg-accent hover:text-accent-ink" onClick={() => setSubmitted(false)}>
                  Отправить ещё одну заявку
                </Button>
              </div>
            ) : (
              <form
                method="post"
                inert={typeof document === "undefined"}
                onSubmit={handleSubmit}
                noValidate
                aria-busy={isSubmitting}
                aria-labelledby="booking-form-title"
                className="grid gap-5 sm:gap-6"
              >
                <div>
                  <Heading level={3} id="booking-form-title" className="text-ink mb-2">
                    Забронировать приём
                  </Heading>
                  <Text variant="body-sm" className="text-muted">
                    Заполните форму — мы согласуем удобное время и подтвердим
                    ваш визит
                  </Text>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
                  <Field
                    label="Ваше имя и фамилия"
                    required
                    error={errors.name}
                  >
                    <Input
                      type="text"
                      name="name"
                      autoComplete="name"
                      readOnly={isSubmitting}
                      required
                      placeholder="например: Рустам Рахимов"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                    />
                  </Field>

                  <Field
                    label="Номер телефона"
                    required
                    error={errors.phone}
                  >
                    <Input
                      type="tel"
                      name="phone"
                      autoComplete="tel"
                      readOnly={isSubmitting}
                      required
                      placeholder="+992 446 60 66 00"
                      value={formData.phone}
                      onChange={(e) =>
                        setFormData({ ...formData, phone: e.target.value })
                      }
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
                  <Field label="Направление / Услуга" error={errors.service}>
                    <Select
                      name="service"
                      disabled={isSubmitting}
                      value={formData.service}
                      onChange={(e) =>
                        setFormData({ ...formData, service: e.target.value })
                      }
                    >
                      <option value="">
                        Выберите услугу (необязательно)
                      </option>
                      <option>Первичный осмотр и 3D-диагностика</option>
                      <option>Лечение кариеса и эстетика</option>
                      <option>Имплантация и хирургия</option>
                      <option>Исправление прикуса (ортодонтия)</option>
                      <option>Виниры и реставрация</option>
                      <option>Профессиональная гигиена</option>
                      <option>Детская стоматология</option>
                    </Select>
                  </Field>

                  <Field label="Желаемая дата визита" error={errors.preferredDate}>
                    <Input
                      type="date"
                      name="preferredDate"
                      min={attempt.retry ? undefined : minimumDate}
                      onFocus={refreshMinimumDate}
                      readOnly={isSubmitting}
                      value={formData.date}
                      onChange={(e) =>
                        setFormData({ ...formData, date: e.target.value })
                      }
                    />
                  </Field>
                </div>

                <div className="pt-2">
                  <ApplicationAttemptNotice kind="booking" status={attempt.status} onDiscard={() => setSubmitError("")} />
                  <Button
                    variant="secondary"
                    size="lg"
                    type="submit"
                    disabled={isSubmitting || attempt.blocked}
                    className="w-full"
                    data-ui-scheme="inverse"
                  >
                    <Calendar aria-hidden="true" />
                    <span>
                      {isSubmitting
                        ? "Отправляем…"
                        : attempt.submitLabel ?? "Записаться на удобное время"}
                    </span>
                  </Button>
                  {submitError && (
                    <Text
                      variant="body-sm"
                      role="alert"
                      className="mt-3 text-center text-error-ink"
                    >
                      {submitError}
                    </Text>
                  )}

                  <Text
                    variant="caption"
                    className="text-muted text-center mt-3 px-2"
                  >
                    Мы свяжемся с вами для подтверждения записи.{" "}
                    <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                      Политика конфиденциальности
                    </a>
                  </Text>
                </div>
              </form>
            )}
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
