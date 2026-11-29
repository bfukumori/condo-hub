"use client";

import { Camera, Loader2, Trash2, X } from "lucide-react";
import Image from "next/image";
import {
  type ChangeEvent,
  type SubmitEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { uploadClassifiedPhoto } from "@/lib/client/upload-image";
import {
  type ClassifiedItemDto,
  MAX_CLASSIFIED_PHOTOS,
} from "@/modules/classifieds/schema";

interface UploadedPhotoItem {
  publicUrl: string;
  previewUrl: string;
  compressedBytes: number;
}

export function CreateClassifiedDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (item: ClassifiedItemDto) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<"SALE" | "DONATION">("SALE");
  const [condition, setCondition] = useState<"USED" | "NEW">("USED");
  const [title, setTitle] = useState("");
  const [priceBrl, setPriceBrl] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<UploadedPhotoItem[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    dialog.setAttribute("closedby", "any");

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    const handleClose = () => {
      onClose();
    };
    dialog.addEventListener("close", handleClose);

    if ("closedBy" in HTMLDialogElement.prototype) {
      return () => {
        dialog.removeEventListener("close", handleClose);
      };
    }

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [onClose]);

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) {
      return;
    }

    const remainingSlots = MAX_CLASSIFIED_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      setErrorMessage(`Limite de ${MAX_CLASSIFIED_PHOTOS} fotos por anúncio.`);
      event.target.value = "";
      return;
    }

    const selectedFiles = Array.from(fileList).slice(0, remainingSlots);
    setUploadingPhotos(true);
    setErrorMessage(null);

    try {
      const uploaded: UploadedPhotoItem[] = [];
      for (const file of selectedFiles) {
        const result = await uploadClassifiedPhoto(file);
        uploaded.push({
          publicUrl: result.publicUrl,
          previewUrl: URL.createObjectURL(file),
          compressedBytes: result.compressedBytes,
        });
      }
      setPhotos((prev) => [...prev, ...uploaded]);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar a foto.",
      );
    } finally {
      setUploadingPhotos(false);
      event.target.value = "";
    }
  }

  function removePhoto(index: number) {
    setPhotos((prev) => {
      const removed = prev[index];
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
  }

  function parsePriceCents(raw: string): number {
    if (kind === "DONATION") {
      return 0;
    }
    const normalized = raw.replace(/\s+/g, "").replace(",", ".");
    const numeric = Number.parseFloat(normalized);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return -1;
    }
    return Math.round(numeric * 100);
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const priceCents = parsePriceCents(priceBrl);
    if (kind === "SALE" && priceCents <= 0) {
      setErrorMessage("Informe um preço válido maior que zero.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/classifieds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          condition,
          title,
          description,
          priceCents,
          photos: photos.map((p) => p.publicUrl),
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        item?: ClassifiedItemDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.item) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível publicar seu anúncio.",
        );
        return;
      }

      for (const p of photos) {
        URL.revokeObjectURL(p.previewUrl);
      }
      setTitle("");
      setPriceBrl("");
      setDescription("");
      setPhotos([]);
      setKind("SALE");
      setCondition("USED");
      onCreated(body.item);
      dialogRef.current?.close();
    } catch {
      setErrorMessage("Erro de conexão ao publicar anúncio.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="create-classified-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-0 shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
        <h1
          id="create-classified-title"
          className="text-base font-bold text-slate-900"
        >
          Novo anúncio nos Classificados
        </h1>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Fechar modal"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 p-4">
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setKind("SALE")}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              kind === "SALE"
                ? "border-teal-700 bg-teal-50 text-teal-800"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            Venda
          </button>
          <button
            type="button"
            onClick={() => {
              setKind("DONATION");
              setPriceBrl("");
            }}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              kind === "DONATION"
                ? "border-emerald-700 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            Doação gratuita
          </button>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="classified-title"
            className="block text-xs font-semibold text-slate-700"
          >
            Título
          </label>
          <input
            id="classified-title"
            type="text"
            required
            minLength={3}
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: Bicicleta aro 29 pouco usada"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="classified-condition"
              className="block text-xs font-semibold text-slate-700"
            >
              Condição
            </label>
            <select
              id="classified-condition"
              value={condition}
              onChange={(e) =>
                setCondition(e.target.value === "NEW" ? "NEW" : "USED")
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            >
              <option value="USED">Usado</option>
              <option value="NEW">Novo</option>
            </select>
          </div>

          {kind === "SALE" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="classified-price"
                className="block text-xs font-semibold text-slate-700"
              >
                Valor (R$)
              </label>
              <input
                id="classified-price"
                type="text"
                inputMode="decimal"
                required
                value={priceBrl}
                onChange={(e) => setPriceBrl(e.target.value)}
                placeholder="150,00"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          ) : (
            <div className="flex items-end">
              <div className="w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-center text-xs font-semibold text-emerald-800">
                Item gratuito
              </div>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="classified-description"
            className="block text-xs font-semibold text-slate-700"
          >
            Descrição
          </label>
          <textarea
            id="classified-description"
            required
            minLength={5}
            maxLength={1500}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Informe detalhes, estado de conservação e melhor horário para retirada."
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Fotos ({photos.length}/{MAX_CLASSIFIED_PHOTOS})
            </span>
            <span className="text-[11px] text-slate-500">
              Comprimidas automaticamente (1080px)
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {photos.map((photo, index) => (
              <div
                key={photo.publicUrl}
                className="relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
              >
                <Image
                  src={photo.previewUrl}
                  alt={`Prévia ${index + 1}`}
                  fill
                  unoptimized
                  className="object-cover"
                />
                <button
                  type="button"
                  onClick={() => removePhoto(index)}
                  aria-label={`Remover foto ${index + 1}`}
                  className="absolute top-1 right-1 rounded-full bg-slate-900/75 p-1 text-white hover:bg-slate-900"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}

            {photos.length < MAX_CLASSIFIED_PHOTOS ? (
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-600 transition-colors hover:border-teal-600 hover:text-teal-700">
                {uploadingPhotos ? (
                  <Loader2
                    className="h-5 w-5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Camera className="h-5 w-5" aria-hidden="true" />
                )}
                <span className="text-[11px] font-medium">
                  {uploadingPhotos ? "Enviando..." : "Adicionar"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={uploadingPhotos}
                  onChange={handleFileSelect}
                  className="sr-only"
                />
              </label>
            ) : null}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || uploadingPhotos}
          className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
        >
          {submitting ? "Publicando..." : "Publicar anúncio (15 dias)"}
        </button>
      </form>
    </dialog>
  );
}
