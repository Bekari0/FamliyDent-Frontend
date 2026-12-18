import { useSyncExternalStore } from "react";
import { Button, Text } from "@/ui-kit";
import {
  applicationAttemptStatus,
  discardApplicationAttempt,
  subscribeToApplicationAttempts,
  type ApplicationKind,
} from "../../lib/api";

export function useApplicationAttempt(kind: ApplicationKind) {
  const status = useSyncExternalStore(
    subscribeToApplicationAttempts,
    () => applicationAttemptStatus(kind),
    () => "none" as const,
  );
  const retry = status === "retry" || status === "retry-memory";
  return {
    status,
    blocked: status === "sending" || status === "sending-memory" || status === "expired" || status === "unavailable",
    retry,
    submitLabel: retry ? "Повторить предыдущую заявку"
      : status === "memory" ? "Отправить новую заявку" : undefined,
  };
}

export function ApplicationAttemptNotice({ kind, status, onDiscard }: {
  kind: ApplicationKind;
  status: ReturnType<typeof applicationAttemptStatus>;
  onDiscard: () => void;
}) {
  if (status === "none" || status === "sending") return null;

  const memoryNotice = "Ключ заявки хранится только в памяти этой вкладки. Повтор возможен только до обновления страницы.";
  const retryNotice = "Результат предыдущей отправки неизвестен. Для повтора введите те же данные, включая выбранную услугу, врача или дату, если они были указаны.";
  const message = {
    retry: `${retryNotice} До подтверждения не обновляйте страницу.`,
    "retry-memory": `${retryNotice} ${memoryNotice}`,
    "sending-memory": memoryNotice,
    expired: "Срок безопасного повтора истёк.",
    unavailable: "Не удалось восстановить предыдущую попытку. Перед новой заявкой уточните, поступила ли предыдущая.",
    memory: "Браузер ограничил доступ к хранилищу. Повтор возможен только до обновления страницы.",
  }[status];

  return (
    <div className="grid gap-2 rounded-xl border border-rule p-3">
      <Text variant="body-sm" role="status">
        {message} Уточнить статус можно по телефону{" "}
        <a className="underline" href="tel:+992446606600">+992 446 60 66 00</a>.
      </Text>
      {status !== "memory" && status !== "sending-memory" && (
        <Button type="button" variant="outline" size="sm" onClick={() => {
          discardApplicationAttempt(kind);
          onDiscard();
        }}>
          Закрыть предыдущую попытку и начать новую
        </Button>
      )}
    </div>
  );
}
