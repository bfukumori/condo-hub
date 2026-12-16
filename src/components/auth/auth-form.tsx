"use client";

import {
  Building2,
  DoorClosed,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  User,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type SubmitEvent, useState } from "react";
import type { CondominiumPublicDto } from "@/modules/memberships/schema";

interface AuthErrorResponse {
  error?: {
    message?: string;
  };
}

interface AuthSuccessResponse {
  memberships?: Array<{
    status: "PENDING" | "APPROVED" | "REJECTED";
  }>;
}

export function AuthForm({
  nextPath,
  initialError,
  condominiums = [],
}: {
  nextPath?: string | null;
  initialError?: string | null;
  condominiums?: CondominiumPublicDto[];
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [condominiumSlug, setCondominiumSlug] = useState(
    condominiums[0]?.slug ?? "",
  );
  const [block, setBlock] = useState("");
  const [unit, setUnit] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialError ?? null,
  );

  const hasCondominiumOptions = condominiums.length > 0;
  const selectedCondo =
    condominiums.find((c) => c.slug === condominiumSlug) ?? condominiums[0];

  const googleHref = nextPath
    ? `/api/auth/google?next=${encodeURIComponent(nextPath)}`
    : "/api/auth/google";

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    const endpoint =
      mode === "login" ? "/api/auth/login" : "/api/auth/register";
    const payload =
      mode === "login"
        ? { email, password }
        : {
            fullName,
            email,
            password,
            whatsapp,
            ...(hasCondominiumOptions && selectedCondo
              ? {
                  condominiumSlug: selectedCondo.slug,
                  block,
                  unit,
                }
              : {}),
          };

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errBody = (await response
          .json()
          .catch(() => ({}))) as AuthErrorResponse;
        setErrorMessage(
          errBody.error?.message ?? "Não foi possível concluir a autenticação.",
        );
        return;
      }

      const data = (await response.json()) as AuthSuccessResponse;
      if (nextPath) {
        router.replace(nextPath);
        router.refresh();
        return;
      }

      const memberships = data.memberships ?? [];
      if (memberships.some((m) => m.status === "APPROVED")) {
        router.replace("/garage");
      } else if (memberships.length > 0) {
        router.replace("/pending");
      } else {
        router.replace("/");
      }
      router.refresh();
    } catch {
      setErrorMessage("Erro de conexão. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Modo de acesso"
        className="grid grid-cols-2 rounded-xl bg-slate-100 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          onClick={() => {
            setMode("login");
            setErrorMessage(null);
          }}
          className={`rounded-lg py-2 text-sm font-medium transition-colors ${
            mode === "login"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Entrar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          onClick={() => {
            setMode("register");
            setErrorMessage(null);
          }}
          className={`rounded-lg py-2 text-sm font-medium transition-colors ${
            mode === "register"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Criar conta
        </button>
      </div>

      <a
        href={googleHref}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50"
      >
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-teal-700">
          G
        </span>
        <span>Continuar com Google</span>
      </a>

      <div className="relative flex items-center py-1">
        <div className="grow border-t border-slate-200" />
        <span className="mx-3 shrink text-xs font-medium uppercase tracking-wider text-slate-400">
          ou com e-mail
        </span>
        <div className="grow border-t border-slate-200" />
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
        >
          {errorMessage}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "register" ? (
          <>
            <div className="space-y-1.5">
              <label
                htmlFor="full-name"
                className="block text-sm font-medium text-slate-700"
              >
                Nome completo
              </label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="full-name"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  enterKeyHint="next"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex: Maria Oliveira"
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="auth-whatsapp"
                className="block text-sm font-medium text-slate-700"
              >
                WhatsApp (com DDD)
              </label>
              <div className="relative">
                <Phone
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="auth-whatsapp"
                  name="whatsapp"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  enterKeyHint="next"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="Ex: (11) 98765-4321"
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>
              <p className="text-xs text-slate-500">
                Armazenado criptografado e exibido mascarado até você aceitar um
                contato.
              </p>
            </div>

            {hasCondominiumOptions ? (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                {condominiums.length === 1 && selectedCondo ? (
                  <div className="flex items-center gap-2 text-xs text-slate-700">
                    <Building2
                      className="h-4 w-4 shrink-0 text-teal-700"
                      aria-hidden="true"
                    />
                    <span>
                      Condomínio: <strong>{selectedCondo.name}</strong>
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="register-condominium"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Condomínio
                    </label>
                    <select
                      id="register-condominium"
                      value={condominiumSlug}
                      onChange={(e) => setCondominiumSlug(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    >
                      {condominiums.map((c) => (
                        <option key={c.id} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="register-block"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Bloco / Torre
                    </label>
                    <div className="relative">
                      <Building2
                        className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="register-block"
                        name="block"
                        type="text"
                        enterKeyHint="next"
                        required
                        value={block}
                        onChange={(e) => setBlock(e.target.value)}
                        placeholder="Ex: Torre A"
                        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-2.5 pl-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="register-unit"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Apartamento
                    </label>
                    <div className="relative">
                      <DoorClosed
                        className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="register-unit"
                        name="unit"
                        type="text"
                        enterKeyHint="next"
                        required
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                        placeholder="Ex: 102"
                        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-2.5 pl-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </>
        ) : null}

        <div className="space-y-1.5">
          <label
            htmlFor="auth-email"
            className="block text-sm font-medium text-slate-700"
          >
            E-mail
          </label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
              className="w-full rounded-xl border border-slate-200 bg-white py-3 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="auth-password"
            className="block text-sm font-medium text-slate-700"
          >
            Senha
          </label>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="auth-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              enterKeyHint="done"
              required
              minLength={mode === "register" ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                mode === "register"
                  ? "Mínimo de 8 caracteres"
                  : "Digite sua senha"
              }
              className="w-full rounded-xl border border-slate-200 bg-white py-3 pr-11 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting
            ? "Processando..."
            : mode === "login"
              ? "Entrar na conta"
              : hasCondominiumOptions
                ? "Criar conta e solicitar acesso"
                : "Criar minha conta"}
        </button>
      </form>
    </div>
  );
}
