export const AUTH_REQUEST_TIMEOUT_MS = 15_000;

/** Bounds auth/role reads that otherwise can keep a login button or route spinner forever. */
export function withAuthTimeout<T>(
  promise: PromiseLike<T>,
  ms = AUTH_REQUEST_TIMEOUT_MS,
  code = "auth-timeout",
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const error = new Error(code) as Error & { code?: string };
      error.code = code;
      reject(error);
    }, ms);

    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

type LocalSignOut = (options: { scope: "local" }) => PromiseLike<unknown>;

/** Clears this device's session only, and never leaves a re-login button waiting forever. */
export async function clearLocalSession(signOut: LocalSignOut): Promise<void> {
  await withAuthTimeout(signOut({ scope: "local" }), 5000).catch(() => undefined);
}

export function isAuthTimeout(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  const message = String((error as { message?: string } | null)?.message || error || "").toLowerCase();
  return code === "auth-timeout" || code === "login-timeout" || message.includes("auth-timeout") || message.includes("login-timeout");
}

/** Auth server responses that mean this device's saved session cannot be used again. */
export function isInvalidSessionError(error: unknown): boolean {
  const e = error as { status?: number; code?: string; message?: string } | null;
  const code = e?.code || "";
  const message = String(e?.message || "").toLowerCase();
  return e?.status === 401 || e?.status === 403
    || code === "session_not_found" || code === "refresh_token_not_found"
    || message.includes("session not found")
    || message.includes("invalid refresh token")
    || message.includes("refresh token not found");
}
