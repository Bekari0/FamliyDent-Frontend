import {
  Button,
  Dialog,
  Field,
  Heading,
  IconButton,
  Input,
  Select,
  Text,
} from "@/ui-kit";
import { Calendar, CheckCircle2, Phone, User, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { ApiError, createBooking } from "../../lib/api";
import { bookingInput, bookingServiceName } from "@familydent/contracts/applications";
import { showFieldErrors } from "../../lib/form-feedback";
import { getDoctors } from "../../lib/data/doctors";
import type { Doctor, Service } from "@familydent/contracts/content-types";
import { ApplicationAttemptNotice, useApplicationAttempt } from "../shared/application-attempt";

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedDoctor?: string;
  preselectedService?: Service;
}

export function BookingModal({
  isOpen,
  onClose,
  preselectedDoctor,
  preselectedService,
}: BookingModalProps) {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctor, setDoctor] = useState(preselectedDoctor || "");
  const service = preselectedService && bookingServiceName(preselectedService);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const attempt = useApplicationAttempt("booking");
  const submitting = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void getDoctors().then(docs => {
      if (active) setDoctors(docs);
    });
    return () => { active = false; };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) setDoctor(preselectedDoctor ?? "");
  }, [isOpen, preselectedDoctor]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting.current || attempt.blocked) return;
    setSubmitError("");
    const parsed = bookingInput.safeParse({
      name, phone, doctor: doctor || undefined, service,
    });
    if (!parsed.success) {
      showFieldErrors(e.currentTarget, parsed.error, setErrors);
      return;
    }
    setErrors({});
    submitting.current = true;
    setIsSubmitting(true);
    try {
      await createBooking({
        name: parsed.data.name, phone: parsed.data.phone,
        doctor: parsed.data.doctor, service: parsed.data.service,
      }, attempt.retry);
      setSubmitted(true);
    } catch (error) {
      setSubmitError("Не удалось отправить заявку. " +
        (error instanceof ApiError ? error.message : "Позвоните нам или попробуйте ещё раз."));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (submitted) {
      setSubmitted(false);
      setName("");
      setPhone("");
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <Dialog
      label="Запись на приём"
      onClose={handleClose}
      className="max-w-md p-6 sm:p-8"
    >
      <IconButton
        onClick={handleClose}
        className="absolute top-4 right-4"
        aria-label="Закрыть"
        data-ui-scheme="default"
      >
        <X className="w-5 h-5" />
      </IconButton>

      {submitted ? (
        <div className="py-8 text-center flex flex-col items-center">
          <div className="w-16 h-16 rounded-full bg-success-soft border border-success/40 text-success flex items-center justify-center mb-4">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <Heading level={3} variant="heading-4" className="mb-2">
            Заявка принята!
          </Heading>
          <Text variant="body-sm" className="text-muted mb-6">
            Администратор клиники Family Dent свяжется с вами в течение 15 минут
            для подтверждения времени записи.
          </Text>
          <Button variant="secondary" size="sm" className="px-6 hover:bg-accent hover:text-accent-ink" onClick={handleClose} autoFocus>
            Отлично
          </Button>
        </div>
      ) : (
        <div>
          <div className="type-overline pr-12 flex items-center gap-2 text-brand-text uppercase mb-1">
            <Calendar className="w-4 h-4" />
            <span>Запись на приём</span>
          </div>
          <Heading
            level={2}
            variant="heading-4"
            className="text-ink mb-2 pr-10"
          >
            Забронируйте время
          </Heading>
          <Text variant="body-sm" className="text-muted mb-6">
            Оставьте контактные данные, и мы свяжемся с вами для выбора удобного
            времени.
          </Text>

          <form onSubmit={handleSubmit} className="grid gap-4" noValidate aria-busy={isSubmitting}>
            {preselectedService && <Text variant="body-sm" className="wrap-anywhere">{preselectedService.title}</Text>}
            {preselectedService && !service && (
              <Text variant="body-sm" role="status">
                Заявка будет отправлена без названия услуги. Уточните его при звонке администратора.
              </Text>
            )}
            {errors.service && <Text variant="body-sm" role="alert">{errors.service}</Text>}
            <Field label="Ваше имя" error={errors.name} required>
              <div className="relative">
                <User className="w-4 h-4 text-brand-text absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  type="text"
                  name="name"
                  autoComplete="name"
                  readOnly={isSubmitting}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Алишер Назаров"
                  className="pl-10"
                  data-ui-scheme="default"
                />
              </div>
            </Field>

            <Field label="Номер телефона" error={errors.phone} required>
              <div className="relative">
                <Phone className="w-4 h-4 text-brand-text absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  type="tel"
                  name="phone"
                  autoComplete="tel"
                  readOnly={isSubmitting}
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+992 446 60 66 00"
                  className="pl-10"
                  data-ui-scheme="default"
                />
              </div>
            </Field>

            <Field label="Врач (необязательно)" error={errors.doctor}>
              <Select
                name="doctor"
                disabled={isSubmitting}
                value={doctor}
                onChange={(e) => setDoctor(e.target.value)}
                data-ui-scheme="default"
              >
                <option value="">Любой свободный специалист</option>
                {doctor && !doctors.some(d => d.name === doctor) && <option value={doctor}>{doctor}</option>}
                {doctors.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name} ({d.specialty})
                  </option>
                ))}
              </Select>
            </Field>

            <ApplicationAttemptNotice kind="booking" status={attempt.status} onDiscard={() => setSubmitError("")} />
            <Button
              variant="secondary"
              size="lg"
              type="submit"
              disabled={isSubmitting || attempt.blocked}
              className="w-full"
              data-ui-scheme="inverse"
            >
              {isSubmitting ? "Отправляем…" : attempt.submitLabel ?? "Записаться на консультацию"}
            </Button>

            {submitError && (
              <Text
                variant="body-sm"
                className="text-error-ink text-center"
                role="alert"
              >
                {submitError}
              </Text>
            )}

            <Text variant="caption" className="text-muted text-center mt-2">
              <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                Политика конфиденциальности
              </a>
            </Text>
          </form>
        </div>
      )}
    </Dialog>
  );
}
