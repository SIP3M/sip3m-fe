import { useEffect, useState } from "react";
import { Loader2, Pencil, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { getProposalById } from "./proposal.api";
import type { AdminSide, Proposal, ReviewSide } from "./proposal.types";

// ─── Popup catatan perbaikan ─────────────────────────────────────────────────
// Muncul saat chip "Administrasi: Perlu Perbaikan" / "Review: Revisi" (atau
// chip status Revisi Administrasi / Revision) diklik di halaman Proposal Saya.
//
// Strategi data: lazy-fetch GET /proposals/:id — tidak ada endpoint baru.
// - Sisi administrasi : adminVerifications[] (sudah ada sebelumnya)
// - Sisi review       : reviews[] + field catatan per aspek (BE PR terpisah)

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

const ADMIN_DECISION_LABEL: Record<string, string> = {
  REVISI: "Revisi",
  TOLAK: "Ditolak — Perlu Perbaikan",
};

const REVIEW_DECISION_LABEL: Record<string, string> = {
  REVISION_MINOR: "Revisi Kecil",
  REVISION_MAJOR: "Revisi Besar",
};

/** Catatan review per aspek — hanya tampil bila terisi. */
const ASPEK_ROWS: Array<{ key: string; label: string }> = [
  { key: "catatan_perumusan", label: "Perumusan Masalah" },
  { key: "catatan_tinjauan", label: "Tinjauan Pustaka" },
  { key: "catatan_metode", label: "Metode Penelitian" },
  { key: "catatan_anggaran", label: "Anggaran" },
  { key: "catatan_luaran", label: "Luaran" },
];

type ReviewRow = NonNullable<Proposal["reviews"]>[number];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  proposalId: number | null;
  adminSide?: AdminSide;
  reviewSide?: ReviewSide;
  /** Buka form edit proposal (sudah ada di ProposalDosen). */
  onEdit?: () => void;
}

export default function RevisionModal({
  open,
  onOpenChange,
  proposalId,
  adminSide,
  reviewSide,
  onEdit,
}: Props) {
  // Cache hasil fetch per proposal — `loading`/`error` di-derive dari ini
  // (hindari setState sinkron di effect).
  const [cache, setCache] = useState<{
    id: number | null;
    detail: Proposal | null;
    error: string | null;
  }>({ id: null, detail: null, error: null });

  useEffect(() => {
    if (!open || proposalId == null) return;

    let cancelled = false;

    // Refetch tiap modal dibuka (data catatan bisa berubah setelah edit)
    getProposalById(proposalId)
      .then((res) => {
        if (!cancelled) {
          setCache({ id: proposalId, detail: res.data, error: null });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCache({
            id: proposalId,
            detail: null,
            error: "Gagal memuat catatan perbaikan. Coba lagi.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, proposalId]);

  const isCurrent = open && proposalId != null && cache.id === proposalId;
  const detail = isCurrent ? cache.detail : null;
  const error = isCurrent ? cache.error : null;
  const loading =
    open && proposalId != null && (cache.id !== proposalId || (!detail && !error));

  const showAdmin = adminSide === "NEEDS_RESUBMIT";
  const showReview = reviewSide === "REVISION";

  // Array sudah urut created_at desc → ambil yang terbaru
  const adminVerification =
    detail?.adminVerifications?.find(
      (item) => item.decision === "REVISI" || item.decision === "TOLAK",
    ) ?? null;

  const reviewNote =
    detail?.reviews?.find(
      (item) =>
        item.decision === "REVISION_MINOR" || item.decision === "REVISION_MAJOR",
    ) ?? null;

  const uncheckedItems =
    adminVerification?.checklist?.filter((item) => !item.checked) ?? [];

  const handleEdit = () => {
    onOpenChange(false);
    onEdit?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="max-w-[calc(100%-2rem)] gap-0 rounded-2xl bg-white p-0 sm:max-w-lg"
      >
        {/* HEADER */}
        <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-6 pt-5 pb-4">
          <div>
            <DialogTitle className="text-base font-bold text-gray-900">
              Catatan Perbaikan
            </DialogTitle>
            {detail?.title && (
              <p className="mt-1 text-xs text-gray-500">{detail.title}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Tutup"
            className="-mt-1 -mr-1 rounded-lg p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 focus-visible:ring-2 focus-visible:ring-gray-200 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* BODY */}
        <div className="max-h-[65vh] overflow-y-auto px-6 py-4">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Memuat catatan...
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
            </div>
          )}

          {!loading && !error && detail && (
            <div className="space-y-5">
              {/* ── Bagian Administrasi ─────────────────────────────── */}
              {showAdmin && (
                <section>
                  <h3 className="mb-2 text-xs font-bold tracking-wide text-amber-700 uppercase">
                    Verifikasi Administrasi
                  </h3>

                  {adminVerification ? (
                    <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          {ADMIN_DECISION_LABEL[adminVerification.decision] ??
                            adminVerification.decision}
                        </span>
                        <span className="text-[11px] text-amber-700">
                          {formatDate(adminVerification.created_at)}
                        </span>
                      </div>

                      <p className="text-sm leading-relaxed text-gray-700">
                        {adminVerification.catatan?.trim() ||
                          "Tidak ada catatan tambahan."}
                      </p>

                      <p className="text-[11px] text-gray-500">
                        Verifikator:{" "}
                        <span className="font-medium text-gray-700">
                          {adminVerification.verifier.name}
                        </span>
                      </p>

                      {/* Checklist — item yang belum dicentang ditandai */}
                      {adminVerification.checklist &&
                        adminVerification.checklist.length > 0 && (
                          <div className="border-t border-amber-200 pt-3">
                            <p className="mb-1.5 text-[11px] font-bold text-amber-800 uppercase">
                              Kelengkapan Berkas
                            </p>
                            <ul className="space-y-1">
                              {adminVerification.checklist.map((item) => (
                                <li
                                  key={item.kode}
                                  className={`flex items-center gap-2 rounded px-2 py-1 text-xs ${
                                    item.checked
                                      ? "text-gray-500"
                                      : "bg-red-50 font-semibold text-red-700"
                                  }`}
                                >
                                  <span aria-hidden="true">
                                    {item.checked ? "✓" : "✕"}
                                  </span>
                                  <span className="flex-1">{item.label}</span>
                                  {!item.checked && (
                                    <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                                      Belum dicentang
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                            {uncheckedItems.length > 0 && (
                              <p className="mt-2 text-[11px] font-semibold text-red-600">
                                {uncheckedItems.length} item belum dilengkapi.
                              </p>
                            )}
                          </div>
                        )}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">
                      Sisi administrasi menunggu perbaikan, tetapi catatan
                      verifikator belum tersedia.
                    </p>
                  )}
                </section>
              )}

              {/* ── Bagian Review Ilmiah ─────────────────────────────── */}
              {showReview && (
                <section>
                  <h3 className="mb-2 text-xs font-bold tracking-wide text-orange-700 uppercase">
                    Review Ilmiah
                  </h3>

                  {reviewNote ? (
                    <div className="space-y-3 rounded-xl border border-orange-200 bg-orange-50/60 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-orange-300 bg-orange-100 px-2.5 py-0.5 text-[11px] font-semibold text-orange-800">
                          {REVIEW_DECISION_LABEL[reviewNote.decision ?? ""] ??
                            reviewNote.decision ??
                            "Revisi"}
                        </span>
                        <span className="text-[11px] text-orange-700">
                          {formatDate(reviewNote.created_at)}
                        </span>
                      </div>

                      {/* Catatan per aspek */}
                      <div className="space-y-2">
                        {ASPEK_ROWS.map(({ key, label }) => {
                          const text = (reviewNote as ReviewRow)[
                            key as keyof ReviewRow
                          ];
                          if (typeof text !== "string" || !text.trim()) return null;
                          return (
                            <div key={key}>
                              <p className="text-[11px] font-bold text-orange-800">
                                {label}
                              </p>
                              <p className="text-sm leading-relaxed text-gray-700">
                                {text}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      {reviewNote.notes?.trim() && (
                        <div>
                          <p className="text-[11px] font-bold text-orange-800">
                            Catatan Umum
                          </p>
                          <p className="text-sm leading-relaxed text-gray-700">
                            {reviewNote.notes}
                          </p>
                        </div>
                      )}

                      {reviewNote.rekomendasi_akhir?.trim() && (
                        <div>
                          <p className="text-[11px] font-bold text-orange-800">
                            Rekomendasi
                          </p>
                          <p className="text-sm leading-relaxed text-gray-700">
                            {reviewNote.rekomendasi_akhir}
                          </p>
                        </div>
                      )}

                      {reviewNote.reviewer?.name && (
                        <p className="text-[11px] text-gray-500">
                          Reviewer:{" "}
                          <span className="font-medium text-gray-700">
                            {reviewNote.reviewer.name}
                          </span>
                        </p>
                      )}

                      {reviewNote.revision_deadline && (
                        <div className="rounded-lg border border-orange-200 bg-white px-3 py-2 text-[11px] text-orange-800">
                          <strong>Tenggat revisi:</strong>{" "}
                          {formatDate(reviewNote.revision_deadline)}
                          <span className="ml-1 text-gray-400">
                            (informatif)
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500">
                      Sisi review meminta perbaikan, tetapi catatan reviewer
                      belum tersedia.
                    </p>
                  )}
                </section>
              )}

              {!showAdmin && !showReview && (
                <p className="text-sm text-gray-500">
                  Tidak ada catatan perbaikan untuk proposal ini.
                </p>
              )}
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="flex flex-col-reverse gap-3 border-t border-gray-100 px-6 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-600 transition-colors hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 sm:flex-none cursor-pointer"
          >
            Mengerti
          </button>

          {onEdit && (
            <button
              type="button"
              onClick={handleEdit}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300 sm:flex-none cursor-pointer"
            >
              <Pencil className="h-4 w-4" /> Edit Proposal
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
