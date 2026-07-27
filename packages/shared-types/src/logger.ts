export interface RedactionConfig {
  redactProductionText: boolean;
  sensitiveQueryParams: string[];
}

export interface LogContext {
  correlationId?: string;
  projectId?: string;
  productId?: string;
  captureId?: string;
  workflowStage?: string;
  operation?: string;
  durationMs?: number;
  resultStatus?: string;
  errorCode?: string;
}

export interface Logger {
  info(message: string, context?: LogContext, data?: unknown): void;
  warn(message: string, context?: LogContext, data?: unknown): void;
  error(message: string, context?: LogContext, data?: unknown): void;
}

const SENSITIVE_KEYS = new Set([
  "authorization",
  "cookie",
  "cookies",
  "token",
  "password",
  "session",
  "set-cookie"
]);

const redactUrl = (value: string, sensitiveQueryParams: string[]): string => {
  try {
    const url = new URL(value);

    for (const key of sensitiveQueryParams) {
      if (url.searchParams.has(key)) {
        url.searchParams.set(key, "[REDACTED]");
      }
    }

    return url.toString();
  } catch {
    return value;
  }
};

export const redactSensitive = (
  input: unknown,
  config: RedactionConfig
): unknown => {
  if (typeof input === "string") {
    return redactUrl(input, config.sensitiveQueryParams);
  }

  if (Array.isArray(input)) {
    return input.map((item) => redactSensitive(item, config));
  }

  if (input && typeof input === "object") {
    return Object.fromEntries(
      Object.entries(input).map(([key, value]) => {
        const lowered = key.toLowerCase();

        if (SENSITIVE_KEYS.has(lowered)) {
          return [key, "[REDACTED]"];
        }

        if (config.redactProductionText && lowered.includes("text")) {
          return [key, "[REDACTED_TEXT]"];
        }

        return [key, redactSensitive(value, config)];
      })
    );
  }

  return input;
};

export class ConsoleLogger implements Logger {
  public constructor(private readonly redactionConfig: RedactionConfig) {}

  public info(message: string, context?: LogContext, data?: unknown): void {
    this.write("INFO", message, context, data);
  }

  public warn(message: string, context?: LogContext, data?: unknown): void {
    this.write("WARN", message, context, data);
  }

  public error(message: string, context?: LogContext, data?: unknown): void {
    this.write("ERROR", message, context, data);
  }

  private write(
    level: "INFO" | "WARN" | "ERROR",
    message: string,
    context?: LogContext,
    data?: unknown
  ): void {
    const payload = {
      level,
      message,
      context,
      data: redactSensitive(data, this.redactionConfig)
    };

    console.log(JSON.stringify(payload));
  }
}
