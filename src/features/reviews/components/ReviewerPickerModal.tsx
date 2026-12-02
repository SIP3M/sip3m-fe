import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Loader2, Search, ShieldAlert, UserRound } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { plotProposal, getReviewerCandidates } from "../review.api";
import type { ReviewerCandidate } from "../review.types";
import {
  getActiveAdminVerifiers,
  type ReviewerOption,
} from "@/features/users/Users.api";

interface Props {
  open: boolean;
  proposalId: number;
  proposalTitle: string;
  onOpenChange: (open: boolean) => void;
  /** Dipanggil setelah plotting berhasil — untuk memuat ulang daftar. */
  onAssigned: (
    reviewer: { id: number; name: string },
    adminVerifier?: { id: number; name: string } | null,
  ) => void;
}

const getErrorMessage = (err: unknown, fallback: string) => {
  if (axios.isAxiosError(err)) {
    return err.response?.data?.message || fallback;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return fallback;
};

/**
 * Modal PLOTTING TERPADU untuk SATU proposal — dua pilihan berdampingan:
 * kiri "Reviewer Penugasan" (wajib), kanan "Verifikator Administrasi"
 * (opsional — tanpa pilihan berarti proposal tetap di antrean klaim bebas).
 * Kandidat reviewer dengan konflik kepentingan tampil namun tidak bisa
 * dipilih. Penugasan masih dapat diubah sesudahnya melalui Edit Penugasan.
 */
export default function ReviewerPickerModal({
  open,
  proposalId,
  proposalTitle,
  onOpenChange,
  onAssigned,
}: Props) {
  const [candidates, setCandidates] = useState<ReviewerCandidate[]>([]);
  const [verifiers, setVerifiers] = useState<ReviewerOption[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedVerifierId, setSelectedVerifierId] = useState<number | null>(
    null,
  );
  const [showConfirm, setShowConfirm] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setSearch("");
    setSelectedId(null);
    setSelectedVerifierId(null);
    setAssignError(null);
    setLoadError(null);
    setCandidates([]);
    setVerifiers([]);

    setIsLoading(true);
    Promise.all([
      getReviewerCandidates(proposalId).then((res) => res.data.candidates),
      getActiveAdminVerifiers(),
    ])
      .then(([cands, verifs]) => {
        if (!cancelled) {
          setCandidates(cands);
          setVerifiers(verifs);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            getErrorMessage(err, "Gagal memuat daftar kandidat reviewer."),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, proposalId]);

  const filteredCandidates = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return candidates;
    return candidates.filter(
      (candidate) =>
        candidate.name.toLowerCase().includes(query) ||
        (candidate.faculty || "").toLowerCase().includes(query),
    );
  }, [candidates, search]);

  const selectedCandidate = useMemo(
    () => candidates.find((candidate) => candidate.id === selectedId) ?? null,
    [candidates, selectedId],
  );

  const selectedVerifier = useMemo(
    () => verifiers.find((verifier) => verifier.id === selectedVerifierId) ?? null,
    [verifiers, selectedVerifierId],
  );

  const handleConfirmAssign = async () => {
    if (selectedId === null) return;

    setIsAssigning(true);
    setAssignError(null);
    try {
      const res = await plotProposal(proposalId, {
        reviewerId: selectedId,
        // Tanpa pilihan verifikator → tidak dikirim (penugasan lama
        // tidak disentuh; umumnya tetap null = antrean klaim bebas).
        ...(selectedVerifierId !== null
          ? { adminVerifierId: selectedVerifierId }
          : {}),
      });
      setShowConfirm(false);
      onAssigned(
        {
          id: res.data.reviewer?.id ?? selectedId,
          name: res.data.reviewer?.name ?? "",
        },
        res.data.adminVerifier ?? null,
      );
    } catch (err: unknown) {
      setAssignError(
        getErrorMessage(
          err,
          "Gagal melakukan plotting. Proposal mungkin sudah terplot.",
        ),
      );
      setShowConfirm(false);
    } finally {
      setIsAssigning(false);
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (isAssigning) return;
    if (!nextOpen) {
      setShowConfirm(false);
      setAssignError(null);
    }
    onOpenChange(nextOpen);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="pr-6 text-left leading-snug">
              Pilih Reviewer
            </DialogTitle>
            <DialogDescription className="line-clamp-2">
              {proposalTitle}
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-700">
            Satu aksi untuk dua penugasan: reviewer ilmiah (penilaian) dan
            verifikator administrasi. Verifikator bersifat opsional — tanpa
            pilihan, proposal tetap di antrean klaim bebas. Keduanya masih
            dapat diubah setelah tersimpan.
          </div>

          {assignError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {assignError}
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-gray-200 py-10 text-sm text-gray-500">
              <Loader2 size={16} className="animate-spin" />
              Memuat kandidat...
            </div>
          ) : loadError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {loadError}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {/* ── Kolom kiri: Reviewer Penugasan (wajib) ── */}
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Reviewer Penugasan <span className="text-red-500">*</span>
                </p>
                <div className="flex items-center gap-2 rounded-lg border border-gray-200 px-3">
                  <Search size={16} className="shrink-0 text-gray-400" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Cari nama atau fakultas..."
                    className="w-full bg-transparent py-2 text-sm outline-none"
                  />
                </div>

                {filteredCandidates.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-gray-200 py-8 text-center text-sm text-gray-500">
                    {candidates.length === 0
                      ? "Tidak ada kandidat reviewer tersedia."
                      : "Tidak ada kandidat yang cocok dengan pencarian."}
                  </div>
                ) : (
                  <fieldset>
                    <legend className="sr-only">Daftar kandidat reviewer</legend>
                    <div className="max-h-[45vh] space-y-2 overflow-y-auto pr-1">
                      {filteredCandidates.map((candidate) => {
                        const isSelected = selectedId === candidate.id;
                        const isDisabled = !candidate.eligible;

                        return (
                          <label
                            key={candidate.id}
                            className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                              isDisabled
                                ? "cursor-not-allowed border-gray-200 bg-gray-50 opacity-70"
                                : isSelected
                                  ? "cursor-pointer border-blue-400 bg-blue-50"
                                  : "cursor-pointer border-gray-200 bg-white hover:border-blue-300"
                            }`}
                          >
                            <input
                              type="radio"
                              name={`reviewer-${proposalId}`}
                              checked={isSelected}
                              disabled={isDisabled}
                              onChange={() => setSelectedId(candidate.id)}
                              className="mt-1 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-medium text-gray-800">
                                  {candidate.name}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                    candidate.is_sebidang
                                      ? "bg-green-100 text-green-700"
                                      : "bg-gray-100 text-gray-600"
                                  }`}
                                >
                                  {candidate.is_sebidang
                                    ? "Sebidang"
                                    : "Lintas fakultas"}
                                </span>
                                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                                  Beban {candidate.beban}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-gray-500">
                                {candidate.faculty || "Fakultas tidak terdaftar"}
                              </p>
                              {isDisabled && candidate.alasan.length > 0 && (
                                <p className="mt-1 flex items-start gap-1 text-xs text-red-600">
                                  <ShieldAlert
                                    size={13}
                                    className="mt-0.5 shrink-0"
                                  />
                                  <span>{candidate.alasan.join("; ")}</span>
                                </p>
                              )}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                )}
              </div>

              {/* ── Kolom kanan: Verifikator Administrasi (opsional) ── */}
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Verifikator Administrasi{" "}
                  <span className="font-normal text-gray-400">(opsional)</span>
                </p>

                {verifiers.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-gray-200 py-8 text-center text-sm text-gray-500">
                    Tidak ada verifikator administrasi aktif.
                  </div>
                ) : (
                  <fieldset>
                    <legend className="sr-only">
                      Daftar verifikator administrasi
                    </legend>
                    <div className="max-h-[45vh] space-y-2 overflow-y-auto pr-1">
                      {/* Opsi jatuh: tetap di antrean klaim bebas */}
                      <label
                        className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                          selectedVerifierId === null
                            ? "cursor-pointer border-blue-400 bg-blue-50"
                            : "cursor-pointer border-gray-200 bg-white hover:border-blue-300"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`verifier-${proposalId}`}
                          checked={selectedVerifierId === null}
                          onChange={() => setSelectedVerifierId(null)}
                          className="mt-1 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="text-sm font-medium text-gray-800">
                            Tanpa pilihan
                          </span>
                          <p className="mt-0.5 text-xs text-gray-500">
                            Proposal tetap di antrean klaim bebas — verifikator
                            mana pun boleh mengambil.
                          </p>
                        </div>
                      </label>

                      {verifiers.map((verifier) => {
                        const isSelected = selectedVerifierId === verifier.id;

                        return (
                          <label
                            key={verifier.id}
                            className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                              isSelected
                                ? "cursor-pointer border-blue-400 bg-blue-50"
                                : "cursor-pointer border-gray-200 bg-white hover:border-blue-300"
                            }`}
                          >
                            <input
                              type="radio"
                              name={`verifier-${proposalId}`}
                              checked={isSelected}
                              onChange={() => setSelectedVerifierId(verifier.id)}
                              className="mt-1 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <UserRound
                                  size={14}
                                  className="shrink-0 text-gray-400"
                                />
                                <span className="text-sm font-medium text-gray-800">
                                  {verifier.name}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-xs text-gray-500">
                                {verifier.email}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => handleOpenChange(false)}
              disabled={isAssigning}
              className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => setShowConfirm(true)}
              disabled={selectedId === null || isLoading || isAssigning}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300"
            >
              {isAssigning && <Loader2 size={15} className="animate-spin" />}
              Plot Penugasan
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={showConfirm}
        onOpenChange={setShowConfirm}
        title="Plot penugasan ini?"
        description={
          <>
            <span className="font-medium text-gray-700">
              {selectedCandidate?.name}
            </span>{" "}
            akan ditugaskan sebagai reviewer
            {selectedVerifier ? (
              <>
                {" "}dan{" "}
                <span className="font-medium text-gray-700">
                  {selectedVerifier.name}
                </span>{" "}
                sebagai verifikator administrasi
              </>
            ) : (
              " (verifikator administrasi tetap di antrean klaim bebas)"
            )}
            . Penugasan masih dapat diubah setelah tersimpan.
          </>
        }
        confirmLabel="Ya, Plot Penugasan"
        cancelLabel="Batal"
        isLoading={isAssigning}
        onConfirm={() => void handleConfirmAssign()}
        variant="default"
      />
    </>
  );
}
