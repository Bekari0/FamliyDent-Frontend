export function showFieldErrors(
  form: HTMLFormElement,
  error: { issues: readonly { path: readonly PropertyKey[]; message: string }[] },
  setErrors: (errors: Record<string, string>) => void,
): void {
  const errors: Record<string, string> = {};
  for (const { path, message } of error.issues) {
    const field = path[0];
    if (typeof field === "string") errors[field] ??= message;
  }
  setErrors(errors);
  const firstInvalid = [...form.elements].find(control =>
    control instanceof HTMLElement && Object.hasOwn(errors, control.getAttribute("name") ?? ""));
  if (firstInvalid instanceof HTMLElement)
    requestAnimationFrame(() => firstInvalid.focus());
}
