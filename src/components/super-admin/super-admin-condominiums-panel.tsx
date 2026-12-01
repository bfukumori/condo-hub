"use client";

import { Building2, Check, Copy, Palette, Pencil, Plus } from "lucide-react";
import { type SubmitEvent, useState } from "react";
import type { CondominiumAdminDto } from "@/modules/condominiums/schema";

function toSlug(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function SuperAdminCondominiumsPanel({
  initialCondominiums,
  hasWhatsapp = false,
}: {
  initialCondominiums: CondominiumAdminDto[];
  hasWhatsapp?: boolean;
}) {
  const [condominiums, setCondominiums] =
    useState<CondominiumAdminDto[]>(initialCondominiums);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [cep, setCep] = useState("");
  const [address, setAddress] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#0f766e");
  const [accentColor, setAccentColor] = useState("#0d9488");
  const [displayName, setDisplayName] = useState("");
  const [assignSelfAsAdmin, setAssignSelfAsAdmin] = useState(true);
  const [adminBlock, setAdminBlock] = useState("Administração");
  const [adminUnit, setAdminUnit] = useState("001");
  const [adminWhatsapp, setAdminWhatsapp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrimaryColor, setEditPrimaryColor] = useState("#0f766e");
  const [editDisplayName, setEditDisplayName] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  function handleNameChange(nextName: string) {
    setName(nextName);
    if (!slugTouched) {
      setSlug(toSlug(nextName));
    }
  }

  async function handleCreate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const response = await fetch("/api/super-admin/condominiums", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          cep,
          address,
          primaryColor,
          accentColor,
          ...(displayName.trim().length > 0
            ? { displayName: displayName.trim() }
            : {}),
          assignSelfAsAdmin,
          ...(assignSelfAsAdmin
            ? {
                ...(adminBlock.trim().length > 0
                  ? { adminBlock: adminBlock.trim() }
                  : {}),
                ...(adminUnit.trim().length > 0
                  ? { adminUnit: adminUnit.trim() }
                  : {}),
                ...(adminWhatsapp.trim().length > 0
                  ? { adminWhatsapp: adminWhatsapp.trim() }
                  : {}),
              }
            : {}),
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        condominium?: CondominiumAdminDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.condominium) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível criar o condomínio.",
        );
        return;
      }

      const created = body.condominium;
      setCondominiums((prev) => [created, ...prev]);
      setName("");
      setSlug("");
      setSlugTouched(false);
      setCep("");
      setAddress("");
      setPrimaryColor("#0f766e");
      setAccentColor("#0d9488");
      setDisplayName("");
      setFeedback(
        `Condomínio "${created.name}" criado. Convite: /join/${created.slug}`,
      );
    } catch {
      setErrorMessage("Erro de conexão ao criar condomínio.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(condo: CondominiumAdminDto) {
    setBusyId(condo.id);
    setErrorMessage(null);

    try {
      const response = await fetch(
        `/api/super-admin/condominiums/${condo.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !condo.isActive }),
        },
      );

      const body = (await response.json().catch(() => ({}))) as {
        condominium?: CondominiumAdminDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.condominium) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível atualizar o condomínio.",
        );
        return;
      }

      const updated = body.condominium;
      setCondominiums((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c)),
      );
    } catch {
      setErrorMessage("Erro de conexão ao atualizar condomínio.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveEdit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingId) {
      return;
    }

    setBusyId(editingId);
    setErrorMessage(null);

    try {
      const response = await fetch(
        `/api/super-admin/condominiums/${editingId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: editName,
            primaryColor: editPrimaryColor,
            displayName:
              editDisplayName.trim().length > 0 ? editDisplayName.trim() : null,
          }),
        },
      );

      const body = (await response.json().catch(() => ({}))) as {
        condominium?: CondominiumAdminDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.condominium) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível salvar as alterações.",
        );
        return;
      }

      const updated = body.condominium;
      setCondominiums((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c)),
      );
      setEditingId(null);
    } catch {
      setErrorMessage("Erro de conexão ao salvar condomínio.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopyInvite(condoSlug: string) {
    const url = `${window.location.origin}/join/${condoSlug}`;
    await navigator.clipboard.writeText(url);
    setCopiedSlug(condoSlug);
    setTimeout(() => setCopiedSlug(null), 2000);
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
      >
        <div className="flex items-center gap-2">
          <Plus className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <h2 className="text-sm font-bold text-slate-900">
            Cadastrar novo condomínio
          </h2>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {errorMessage}
          </div>
        ) : null}

        {feedback ? (
          <div
            role="status"
            className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-900"
          >
            {feedback}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label
            htmlFor="condo-name"
            className="block text-xs font-semibold text-slate-700"
          >
            Nome do condomínio
          </label>
          <input
            id="condo-name"
            type="text"
            required
            minLength={3}
            maxLength={120}
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="Ex: Condomínio Jardim das Flores"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="condo-slug"
              className="block text-xs font-semibold text-slate-700"
            >
              Slug (URL /join/...)
            </label>
            <input
              id="condo-slug"
              type="text"
              required
              minLength={3}
              maxLength={80}
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value.toLowerCase());
              }}
              placeholder="jardim-das-flores"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="condo-cep"
              className="block text-xs font-semibold text-slate-700"
            >
              CEP
            </label>
            <input
              id="condo-cep"
              type="text"
              required
              value={cep}
              onChange={(e) => setCep(e.target.value)}
              placeholder="01310-100"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="condo-address"
            className="block text-xs font-semibold text-slate-700"
          >
            Endereço completo
          </label>
          <input
            id="condo-address"
            type="text"
            required
            minLength={5}
            maxLength={240}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Av. Brasil, 500 - Centro, São Paulo - SP"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Palette className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            <span>White-Label (opcional)</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
              <span>Cor primária</span>
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>

            <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
              <span>Cor destaque</span>
              <input
                type="color"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
          </div>

          <input
            type="text"
            aria-label="Nome de exibição white-label"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Nome curto no cabeçalho (opcional)"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={assignSelfAsAdmin}
            onChange={(e) => setAssignSelfAsAdmin(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-teal-700"
          />
          <span>Me vincular automaticamente como Admin aprovado</span>
        </label>

        {assignSelfAsAdmin ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="admin-block"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Bloco / Torre
                </label>
                <input
                  id="admin-block"
                  type="text"
                  maxLength={40}
                  value={adminBlock}
                  onChange={(e) => setAdminBlock(e.target.value)}
                  placeholder="Administração"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="admin-unit"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Unidade / Sala
                </label>
                <input
                  id="admin-unit"
                  type="text"
                  maxLength={40}
                  value={adminUnit}
                  onChange={(e) => setAdminUnit(e.target.value)}
                  placeholder="001"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="admin-whatsapp"
                className="block text-xs font-semibold text-slate-700"
              >
                {hasWhatsapp
                  ? "Seu WhatsApp (opcional para atualizar)"
                  : "Seu WhatsApp com DDD (obrigatório)"}
              </label>
              <input
                id="admin-whatsapp"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required={!hasWhatsapp}
                value={adminWhatsapp}
                onChange={(e) => setAdminWhatsapp(e.target.value)}
                placeholder="Ex: (11) 98765-4321"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
        >
          {submitting ? "Criando condomínio..." : "Criar condomínio"}
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Condomínios cadastrados ({condominiums.length})
        </h2>

        {condominiums.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
            Nenhum condomínio cadastrado.
          </div>
        ) : (
          <ul className="space-y-3">
            {condominiums.map((condo) => {
              const isBusy = busyId === condo.id;
              const isEditingThis = editingId === condo.id;
              return (
                <li
                  key={condo.id}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        style={{
                          backgroundColor: condo.brandConfig.primaryColor,
                        }}
                        className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white"
                      >
                        <Building2 className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {condo.name}
                        </p>
                        <p className="truncate font-mono text-[11px] text-slate-500">
                          /join/{condo.slug}
                        </p>
                        <p className="text-xs text-slate-600">
                          {condo.address}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditingThis) {
                            setEditingId(null);
                          } else {
                            setEditingId(condo.id);
                            setEditName(condo.name);
                            setEditPrimaryColor(condo.brandConfig.primaryColor);
                            setEditDisplayName(
                              condo.brandConfig.displayName ?? "",
                            );
                          }
                        }}
                        aria-label={`Editar ${condo.name}`}
                        className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          condo.isActive
                            ? "bg-teal-50 text-teal-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {condo.isActive ? "Ativo" : "Inativo"}
                      </span>
                    </div>
                  </div>

                  {isEditingThis ? (
                    <form onSubmit={handleSaveEdit} className="space-y-2 pt-1">
                      <input
                        type="text"
                        required
                        minLength={3}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs">
                          <span>Cor primária</span>
                          <input
                            type="color"
                            value={editPrimaryColor}
                            onChange={(e) =>
                              setEditPrimaryColor(e.target.value)
                            }
                            className="h-5 w-7 border-0 bg-transparent p-0"
                          />
                        </label>
                        <input
                          type="text"
                          value={editDisplayName}
                          onChange={(e) => setEditDisplayName(e.target.value)}
                          placeholder="Nome curto"
                          className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={isBusy}
                          className="flex-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-semibold text-white"
                        >
                          Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  ) : null}

                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {condo.membersCount} vínculo(s) • {condo.pendingCount}{" "}
                      pendente(s)
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyInvite(condo.slug)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      {copiedSlug === condo.slug ? (
                        <>
                          <Check
                            className="h-3.5 w-3.5 text-teal-700"
                            aria-hidden="true"
                          />
                          <span>Link copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copiar convite</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleActive(condo)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {condo.isActive ? "Desativar" : "Ativar"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
