import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

import {
  DomainError,
  err,
  ok,
  type DomainError as DomainErrorType,
  type Result
} from "@wyndrom/shared-types";

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^localhost\./i,
  /^[^.]+$/i
];

const BLOCKED_EXACT_HOSTS = new Set([
  "169.254.169.254",
  "metadata.google.internal",
  "metadata",
  "metadata.aws.internal"
]);

const isPrivateIpv4 = (value: string): boolean =>
  /^127\./.test(value) ||
  /^10\./.test(value) ||
  /^192\.168\./.test(value) ||
  /^169\.254\./.test(value) ||
  /^172\.(1[6-9]|2\d|3[0-1])\./.test(value);

const isPrivateIpv6 = (value: string): boolean => {
  const normalized = value.toLowerCase().replace(/^\[|\]$/g, "");
  return (
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb")
  );
};

const isBlockedIp = (value: string): boolean => {
  const normalized = value.toLowerCase().replace(/^\[|\]$/g, "");
  const version = isIP(normalized);

  if (version === 4) {
    return isPrivateIpv4(normalized);
  }

  if (version === 6) {
    return isPrivateIpv6(normalized);
  }

  return false;
};

const hasEmbeddedCredentials = (url: URL): boolean =>
  url.username.length > 0 || url.password.length > 0;

export interface NetworkPolicy {
  allowPrivateNetworks: boolean;
  blockedPorts: number[];
  allowedProtocols: string[];
  allowedDomains: string[];
  blockedDomains: string[];
  maximumRedirects?: number;
}

export interface ResolvedNetworkTarget {
  url: URL;
  resolvedAddresses: string[];
}

export const DEFAULT_NETWORK_POLICY: NetworkPolicy = {
  allowPrivateNetworks: false,
  blockedPorts: [22, 25, 3306, 5432, 6379],
  allowedProtocols: ["https:", "http:"],
  allowedDomains: [],
  blockedDomains: ["169.254.169.254", "metadata.google.internal"],
  maximumRedirects: 5
};

const createPolicyError = (input: {
  code: DomainErrorType["code"];
  message: string;
  details?: Record<string, string | number | boolean | null>;
}): Result<never, DomainErrorType> =>
  err(
    new DomainError({
      code: input.code,
      message: input.message,
      retryable: false,
      ...(input.details ? { details: input.details } : {})
    })
  );

export const validateCaptureUrl = (
  targetUrl: string,
  policy: NetworkPolicy = DEFAULT_NETWORK_POLICY
): Result<URL, DomainErrorType> => {
  let parsed: URL;

  try {
    parsed = new URL(targetUrl);
  } catch {
    return createPolicyError({
      code: "VALIDATION_ERROR",
      message: "Target URL is invalid."
    });
  }

  if (!policy.allowedProtocols.includes(parsed.protocol)) {
    return createPolicyError({
      code: "VALIDATION_ERROR",
      message: `Unsupported protocol "${parsed.protocol}".`
    });
  }

  if (hasEmbeddedCredentials(parsed)) {
    return createPolicyError({
      code: "CAPTURE_TARGET_BLOCKED",
      message: "URLs with embedded credentials are not allowed.",
      details: {
        category: "credentials"
      }
    });
  }

  if (parsed.port) {
    const port = Number(parsed.port);

    if (policy.blockedPorts.includes(port)) {
      return createPolicyError({
        code: "CAPTURE_TARGET_BLOCKED",
        message: `Port "${parsed.port}" is blocked by capture policy.`,
        details: {
          category: "port"
        }
      });
    }
  }

  const hostname = parsed.hostname.toLowerCase();

  if (BLOCKED_EXACT_HOSTS.has(hostname) || policy.blockedDomains.includes(hostname)) {
    return createPolicyError({
      code: "CAPTURE_TARGET_BLOCKED",
      message: "The requested destination is blocked by capture policy.",
      details: {
        category: "hostname"
      }
    });
  }

  if (
    !policy.allowPrivateNetworks &&
    (PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(hostname)) ||
      isBlockedIp(hostname))
  ) {
    return createPolicyError({
      code: "CAPTURE_TARGET_BLOCKED",
      message: "The requested destination is blocked by capture policy.",
      details: {
        category: "private-network"
      }
    });
  }

  if (
    policy.allowedDomains.length > 0 &&
    !policy.allowedDomains.some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`)
    )
  ) {
    return createPolicyError({
      code: "CAPTURE_TARGET_BLOCKED",
      message: "The requested destination is outside the allowed capture domains.",
      details: {
        category: "allowlist"
      }
    });
  }

  return ok(parsed);
};

export const resolveCaptureTarget = async (
  targetUrl: string,
  policy: NetworkPolicy = DEFAULT_NETWORK_POLICY
): Promise<Result<ResolvedNetworkTarget, DomainErrorType>> => {
  const validated = validateCaptureUrl(targetUrl, policy);
  if (!validated.ok) {
    return validated;
  }

  const hostname = validated.value.hostname;
  const directIpVersion = isIP(hostname);

  if (directIpVersion !== 0) {
    if (!policy.allowPrivateNetworks && isBlockedIp(hostname)) {
      return createPolicyError({
        code: "CAPTURE_TARGET_BLOCKED",
        message: "The requested destination is blocked by capture policy.",
        details: {
          category: "private-network"
        }
      });
    }

    return ok({
      url: validated.value,
      resolvedAddresses: [hostname]
    });
  }

  try {
    const resolved = await lookup(hostname, { all: true, verbatim: true });
    const addresses = Array.from(
      new Set(
        resolved
          .map((item) => item.address.toLowerCase())
          .filter((value) => value.length > 0)
      )
    );

    if (addresses.length === 0) {
      return createPolicyError({
        code: "CAPTURE_DNS_RESOLUTION_FAILED",
        message: "The requested destination could not be resolved safely.",
        details: {
          category: "dns"
        }
      });
    }

    if (!policy.allowPrivateNetworks && addresses.some((address) => isBlockedIp(address))) {
      return createPolicyError({
        code: "CAPTURE_TARGET_BLOCKED",
        message: "The requested destination is blocked by capture policy.",
        details: {
          category: "private-network"
        }
      });
    }

    return ok({
      url: validated.value,
      resolvedAddresses: addresses
    });
  } catch {
    return createPolicyError({
      code: "CAPTURE_DNS_RESOLUTION_FAILED",
      message: "The requested destination could not be resolved safely.",
      details: {
        category: "dns"
      }
    });
  }
};
