"use client";

import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  MapPin,
  Trash2,
  Upload,
} from "lucide-react";
import Image from "next/image";
import { type ChangeEvent, type SubmitEvent, useEffect, useState } from "react";
import {
  isPdfFile,
  type RenderedPdfPageResult,
  renderPdfPageToImage,
} from "@/lib/client/pdf-to-image";
import {
  uploadCompressedGarageMap,
  uploadGarageMapPhoto,
} from "@/lib/client/upload-image";
import type { GarageMapDto } from "@/modules/garage/schema";

export function AdminGarageMapsPanel({
  initialMaps,
}: {
  initialMaps: GarageMapDto[];
}) {
  const [maps, setMaps] = useState<GarageMapDto[]>(initialMaps);
  const [floorName, setFloorName] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [pendingPdfFile, setPendingPdfFile] = useState<File | null>(null);
  const [pdfRendered, setPdfRendered] = useState<RenderedPdfPageResult | null>(
    null,
  );
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [renderingPdf, setRenderingPdf] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) {
        URL.revokeObjectURL(pdfPreviewUrl);
      }
    };
  }, [pdfPreviewUrl]);

  function clearSelectedFile() {
    setImageUrl(null);
    setPendingPdfFile(null);
    setPdfRendered(null);
    setPdfPreviewUrl(null);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setErrorMessage(null);
    clearSelectedFile();

    if (isPdfFile(file)) {
      setRenderingPdf(true);
      try {
        const rendered = await renderPdfPageToImage(file, 1, {
          maxDimension: 2400,
          quality: 0.88,
        });

        if (rendered.numPages === 1) {
          setRenderingPdf(false);
          setUploading(true);
          const uploaded = await uploadCompressedGarageMap(rendered.compressed);
          setImageUrl(uploaded.publicUrl);
        } else {
          setPendingPdfFile(file);
          setPdfRendered(rendered);
          setPdfPreviewUrl(URL.createObjectURL(rendered.compressed.blob));
        }
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Falha ao converter o PDF da planta.",
        );
      } finally {
        setRenderingPdf(false);
        setUploading(false);
        event.target.value = "";
      }
      return;
    }

    setUploading(true);
    try {
      const result = await uploadGarageMapPhoto(file);
      setImageUrl(result.publicUrl);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Falha ao enviar a planta da garagem.",
      );
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  async function handleChangePdfPage(nextPage: number) {
    if (
      !pendingPdfFile ||
      !pdfRendered ||
      nextPage < 1 ||
      nextPage > pdfRendered.numPages ||
      nextPage === pdfRendered.pageNumber
    ) {
      return;
    }

    setRenderingPdf(true);
    setErrorMessage(null);
    try {
      const rendered = await renderPdfPageToImage(pendingPdfFile, nextPage, {
        maxDimension: 2400,
        quality: 0.88,
      });
      setPdfRendered(rendered);
      setPdfPreviewUrl(URL.createObjectURL(rendered.compressed.blob));
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível renderizar esta página do PDF.",
      );
    } finally {
      setRenderingPdf(false);
    }
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!imageUrl && !pdfRendered) {
      setErrorMessage("Envie a imagem ou PDF da planta antes de salvar.");
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    try {
      let finalImageUrl = imageUrl;
      if (!finalImageUrl && pdfRendered) {
        setUploading(true);
        const uploaded = await uploadCompressedGarageMap(
          pdfRendered.compressed,
        );
        finalImageUrl = uploaded.publicUrl;
        setImageUrl(finalImageUrl);
        setUploading(false);
      }

      if (!finalImageUrl) {
        setErrorMessage("Envie a imagem ou PDF da planta antes de salvar.");
        return;
      }

      const response = await fetch("/api/admin/garage-maps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ floorName, imageUrl: finalImageUrl }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        map?: GarageMapDto;
        error?: { message?: string };
      };

      if (!response.ok || !body.map) {
        setErrorMessage(
          body.error?.message ?? "Não foi possível salvar a planta.",
        );
        return;
      }

      const created = body.map;
      setMaps((prev) => [...prev, created]);
      setFloorName("");
      clearSelectedFile();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Erro de conexão ao salvar planta.",
      );
    } finally {
      setUploading(false);
      setSaving(false);
    }
  }

  async function handleDelete(mapId: string) {
    setBusyId(mapId);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/admin/garage-maps/${mapId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        setErrorMessage(
          body.error?.message ?? "Não foi possível remover a planta.",
        );
        return;
      }
      setMaps((prev) => prev.filter((m) => m.id !== mapId));
    } catch {
      setErrorMessage("Erro de conexão ao remover planta.");
    } finally {
      setBusyId(null);
    }
  }

  const previewSrc = imageUrl ?? pdfPreviewUrl;

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
      >
        <h2 className="text-sm font-bold text-slate-900">
          Adicionar planta de pavimento
        </h2>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label
            htmlFor="admin-floor-name"
            className="block text-xs font-semibold text-slate-700"
          >
            Nome do pavimento
          </label>
          <input
            id="admin-floor-name"
            type="text"
            required
            minLength={2}
            maxLength={60}
            value={floorName}
            onChange={(e) => setFloorName(e.target.value)}
            placeholder="Ex: Subsolo 1"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        {previewSrc ? (
          <div className="space-y-2.5">
            {pdfRendered && pdfRendered.numPages > 1 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <FileText
                    className="h-4 w-4 text-teal-700"
                    aria-hidden="true"
                  />
                  <span>
                    Página {pdfRendered.pageNumber} de {pdfRendered.numPages}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={
                      renderingPdf || saving || pdfRendered.pageNumber <= 1
                    }
                    onClick={() =>
                      handleChangePdfPage(pdfRendered.pageNumber - 1)
                    }
                    aria-label="Página anterior do PDF"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <select
                    aria-label="Selecionar página do PDF"
                    disabled={renderingPdf || saving}
                    value={pdfRendered.pageNumber}
                    onChange={(e) =>
                      handleChangePdfPage(Number(e.target.value))
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                  >
                    {Array.from(
                      { length: pdfRendered.numPages },
                      (_, idx) => idx + 1,
                    ).map((page) => (
                      <option key={page} value={page}>
                        Página {page}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={
                      renderingPdf ||
                      saving ||
                      pdfRendered.pageNumber >= pdfRendered.numPages
                    }
                    onClick={() =>
                      handleChangePdfPage(pdfRendered.pageNumber + 1)
                    }
                    aria-label="Próxima página do PDF"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : null}

            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              <Image
                src={previewSrc}
                alt="Prévia da planta enviada"
                fill
                unoptimized
                className="object-contain"
              />
              {renderingPdf ? (
                <div className="absolute inset-0 flex items-center justify-center bg-white/75">
                  <Loader2
                    className="h-5 w-5 animate-spin text-teal-700"
                    aria-hidden="true"
                  />
                </div>
              ) : null}
            </div>

            <button
              type="button"
              disabled={renderingPdf || uploading || saving}
              onClick={clearSelectedFile}
              className="text-xs font-semibold text-rose-600 hover:underline disabled:opacity-50"
            >
              Trocar arquivo da planta
            </button>
          </div>
        ) : (
          <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-slate-600 transition-colors hover:border-teal-600 hover:text-teal-700">
            {uploading || renderingPdf ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-5 w-5" aria-hidden="true" />
            )}
            <span className="text-xs font-semibold">
              {renderingPdf
                ? "Convertendo PDF..."
                : uploading
                  ? "Comprimindo e enviando..."
                  : "Enviar planta (PDF, JPEG, PNG ou WebP)"}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"
              disabled={uploading || renderingPdf}
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
        )}

        <button
          type="submit"
          disabled={
            saving || uploading || renderingPdf || (!imageUrl && !pdfRendered)
          }
          className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
        >
          {saving ? "Salvando planta..." : "Salvar planta"}
        </button>
      </form>

      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Plantas cadastradas ({maps.length})
        </h3>

        {maps.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
            <MapPin
              className="mx-auto h-6 w-6 text-slate-400"
              aria-hidden="true"
            />
            <p className="mt-1.5 text-xs font-medium text-slate-600">
              Nenhuma planta cadastrada para este condomínio.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {maps.map((map) => (
              <li
                key={map.id}
                className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    {map.floorName}
                  </p>
                  <button
                    type="button"
                    disabled={busyId === map.id}
                    onClick={() => handleDelete(map.id)}
                    aria-label={`Remover planta ${map.floorName}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Remover</span>
                  </button>
                </div>

                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-slate-100 bg-slate-50">
                  <Image
                    src={map.imageUrl}
                    alt={`Planta ${map.floorName}`}
                    fill
                    unoptimized
                    className="object-contain"
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
