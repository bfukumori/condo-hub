const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const JOIN_PATH_REGEX = /^\/join\/([^/]+)\/?$/i;

function normalizeAndValidateSlug(candidate: string): string | null {
  const normalized = candidate.trim().toLowerCase();
  if (normalized.length < 2 || normalized.length > 80) {
    return null;
  }
  return SLUG_REGEX.test(normalized) ? normalized : null;
}

/**
 * Extracts a normalized condominium slug from a plain code, relative path,
 * schemeless domain path, or full invite URL (`/join/<slug>`).
 */
export function extractCondominiumSlug(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return null;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const match = JOIN_PATH_REGEX.exec(url.pathname);
      if (!match?.[1]) {
        return null;
      }
      return normalizeAndValidateSlug(decodeURIComponent(match[1]));
    } catch {
      return null;
    }
  }

  if (trimmed.includes("/") || trimmed.includes("?") || trimmed.includes("#")) {
    const withoutQueryOrHash = trimmed.split(/[?#]/, 1)[0] ?? "";
    const joinIndex = withoutQueryOrHash.toLowerCase().indexOf("/join/");

    let pathCandidate: string | null = null;
    if (joinIndex !== -1) {
      pathCandidate = withoutQueryOrHash.slice(joinIndex);
    } else if (/^join\//i.test(withoutQueryOrHash)) {
      pathCandidate = `/${withoutQueryOrHash}`;
    }

    if (!pathCandidate) {
      return null;
    }

    const match = JOIN_PATH_REGEX.exec(pathCandidate);
    if (!match?.[1]) {
      return null;
    }

    try {
      return normalizeAndValidateSlug(decodeURIComponent(match[1]));
    } catch {
      return null;
    }
  }

  return normalizeAndValidateSlug(trimmed);
}
