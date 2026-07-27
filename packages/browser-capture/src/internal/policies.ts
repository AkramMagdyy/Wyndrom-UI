import {
  DomainError,
  err,
  ok,
  type DomainError as DomainErrorType,
  type Result
} from "@wyndrom/shared-types";

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^\[::1\]$/i
];

export interface NetworkPolicy {
  allowPrivateNetworks: boolean;
  blockedPorts: number[];
  allowedProtocols: string[];
  allowedDomains: string[];
  blockedDomains: string[];
}

export const DEFAULT_NETWORK_POLICY: NetworkPolicy = {
  allowPrivateNetworks: false,
  blockedPorts: [22, 25, 3306, 5432, 6379],
  allowedProtocols: ["https:", "http:"],
  allowedDomains: [],
  blockedDomains: ["169.254.169.254"]
};

export const validateCaptureUrl = (
  targetUrl: string,
  policy: NetworkPolicy = DEFAULT_NETWORK_POLICY
): Result<URL, DomainErrorType> => {
  let parsed: URL;

  try {
    parsed = new URL(targetUrl);
  } catch {
    return err(
      new DomainError({
        code: "VALIDATION_ERROR",
        message: "Target URL is invalid."
      })
    );
  }

  if (!policy.allowedProtocols.includes(parsed.protocol)) {
    return err(
      new DomainError({
        code: "VALIDATION_ERROR",
        message: `Unsupported protocol "${parsed.protocol}".`
      })
    );
  }

  if (parsed.protocol === "file:") {
    return err(
      new DomainError({
        code: "VALIDATION_ERROR",
        message: "Local file URLs are not allowed."
      })
    );
  }

  if (parsed.port) {
    const port = Number(parsed.port);

    if (policy.blockedPorts.includes(port)) {
      return err(
        new DomainError({
          code: "VALIDATION_ERROR",
          message: `Port "${parsed.port}" is blocked by capture policy.`
        })
      );
    }
  }

  if (policy.blockedDomains.includes(parsed.hostname)) {
    return err(
      new DomainError({
        code: "VALIDATION_ERROR",
        message: `Domain "${parsed.hostname}" is blocked by capture policy.`
      })
    );
  }

  if (
    !policy.allowPrivateNetworks &&
    PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(parsed.hostname))
  ) {
    return err(
      new DomainError({
        code: "VALIDATION_ERROR",
        message: `Private or loopback host "${parsed.hostname}" is blocked by capture policy.`
      })
    );
  }

  if (
    policy.allowedDomains.length > 0 &&
    !policy.allowedDomains.some(
      (domain) =>
        parsed.hostname === domain || parsed.hostname.endsWith(`.${domain}`)
    )
  ) {
    return err(
      new DomainError({
        code: "VALIDATION_ERROR",
        message: `Domain "${parsed.hostname}" is not in the allowed capture list.`
      })
    );
  }

  return ok(parsed);
};
