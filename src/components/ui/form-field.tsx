import * as React from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";

export interface FormValidationMessageProps {
  id?: string;
  message?: string | null;
  variant?: "error" | "hint" | "success";
  className?: string;
}

export function FormValidationMessage({
  id,
  message,
  variant = "error",
  className,
}: FormValidationMessageProps) {
  if (!message) return null;

  const isError = variant === "error";
  const isSuccess = variant === "success";
  const Icon = isError ? AlertCircle : isSuccess ? CheckCircle2 : Info;

  return (
    <p
      id={id}
      role={isError ? "alert" : undefined}
      aria-live={isError ? "polite" : undefined}
      className={cn(
        "flex items-center gap-1.5 text-xs font-medium mt-1.5",
        isError && "text-destructive",
        isSuccess && "text-success",
        variant === "hint" && "text-muted-foreground font-normal",
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

export interface FormFieldProps {
  id?: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  successMessage?: string | null;
  children: React.ReactElement;
  className?: string;
}

export function FormField({
  id,
  label,
  required = false,
  hint,
  error,
  successMessage,
  children,
  className,
}: FormFieldProps) {
  const autoId = React.useId();
  const fieldId = id || autoId;
  const messageId = `${fieldId}-message`;
  const hasMessage = Boolean(error || successMessage || hint);

  const enhancedChild = React.isValidElement(children)
    ? React.cloneElement(children as React.ReactElement<any>, {
        id: (children.props as any).id || fieldId,
        "aria-invalid": error ? true : (children.props as any)["aria-invalid"],
        "aria-describedby": hasMessage ? messageId : (children.props as any)["aria-describedby"],
      })
    : children;

  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={fieldId} className="text-[13px] font-medium text-foreground">
        {label}
        {required && (
          <span className="ml-1 text-destructive" aria-hidden="true">
            *
          </span>
        )}
      </Label>
      {enhancedChild}
      {error ? (
        <FormValidationMessage id={messageId} variant="error" message={error} />
      ) : successMessage ? (
        <FormValidationMessage id={messageId} variant="success" message={successMessage} />
      ) : hint ? (
        <FormValidationMessage id={messageId} variant="hint" message={hint} />
      ) : null}
    </div>
  );
}
