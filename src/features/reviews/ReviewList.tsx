import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Inbox, Pencil, Search } from "lucide-react";
import ProposalReviewerRow from "./components/ProposalReviewerRow";
import ReviewerPickerModal from "./components/ReviewerPickerModal";
import EditReviewerModal from "./components/EditReviewerModal";
import PlotToReviewerModal from "./components/PlotToReviewerModal";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import {
  bulkAssignProposalReviewers,
  getAllProposals,
  type BulkAssignReviewersResponse,
} from "@/features/proposals/proposal.api";
import { Proposal } from "@/features/proposals/proposal.types";
import Pagination from "@/components/common/Pagination";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const ITEMS_PER_PAGE = 5;

const STATUS_FILTER_OPTIONS = [
  { value: "ALL", label: "Semua Status" },
  { value: "DRAFT", label: "Draft" },
  { value: "SUBMITTED", label: "Diajukan — antrean administrasi" },
  { value: "ADMIN_REVISION", label: "Revisi Administrasi" },
  { value: "ADMIN_VERIFIED", label: "Terverifikasi — siap plotting" },
  { value: "UNDER_REVIEW", label: "Under Review" },
  { value: "REVISION", label: "Revision" },
  { value: "REVIEW_DONE", label: "Menunggu Keputusan" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "REJECTED", label: "Rejected" },
  { value: "APPROVED", label: "Approved" },
] as const;

type StatusFilterValue = (typeof STATUS_FILTER_OPTIONS)[number]["value"];
type ProposalStatusFilterValue = Exclude<StatusFilterValue, "ALL">;

const normalizeStatus = (status: string) => status.trim().toUpperCase();

/**
 * Status yang boleh menerima PLOTTING TERPADU — samakan dengan gate
 * backend (SUBMITTED / ADMIN_REVISION / ADMIN_VERIFIED). Penugasan boleh
 * dilakukan sebelum verifikasi administrasi selesai; reviewer ilmiah
 * baru menilai setelah administrasi LOLOS.
 */
const PLOTTABLE_STATUSES: readonly string[] = [
  "SUBMITTED",
  "ADMIN_REVISION",
  "ADMIN_VERIFIED",
];

const isPlottableStatus = (status: string) =>
  PLOTTABLE_STATUSES.includes(normalizeStatus(status));

const isStatusFilteredResult = (
  items: Array<{ status: string }>,
  selectedStatus: StatusFilterValue,
) => {
  if (selectedStatus === "ALL") return true;
  const target = normalizeStatus(selectedStatus);
  return items.every((item) => normalizeStatus(item.status) === target);
};

const formatProposalCode = (id: number) =>
  `PROP-${String(id).padStart(4, "0")}`;

const getErrorMessage = (err: unknown, fallback: string) => {
  if (axios.isAxiosError(err)) {
    return err.response?.data?.message || fallback;
  }

  if (err instanceof Error) {
    return err.message;
  }

  return fallback;
};

export default function ReviewList() {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [selectedProposals, setSelectedProposals] = useState<Proposal[]>([]);
  const [allSubmittedProposals, setAllSubmittedProposals] = useState<
    Proposal[]
  >([]);
  const [isSelectingAll, setIsSelectingAll] = useState(false);

  const [isLoadingProposals, setIsLoadingProposals] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("ALL");
  const [detailProposal, setDetailProposal] = useState<Proposal | null>(null);
  const [pickingProposal, setPickingProposal] = useState<Proposal | null>(null);
  const [editingProposal, setEditingProposal] = useState<Proposal | null>(null);
  const [showBulkConfirm, setShowBulkConfirm] = useState(false);
  const [showPlotToReviewer, setShowPlotToReviewer] = useState(false);

  const loadAllProposalPages = useCallback(
    async (search = "", status: StatusFilterValue = "ALL") => {
      const statusParam: ProposalStatusFilterValue | undefined =
        status === "ALL" ? undefined : status;
      const firstPage = await getAllProposals({ page: 1, search, status: statusParam });
      const all = [...firstPage.data];

      if (firstPage.meta.totalPages > 1) {
        const requests: ReturnType<typeof getAllProposals>[] = [];
        for (let page = 2; page <= firstPage.meta.totalPages; page++) {
          requests.push(getAllProposals({ page, search, status: statusParam }));
        }

        const rest = await Promise.all(requests);
        rest.forEach((res) => all.push(...res.data));
      }

      return all;
    },
    [],
  );

  // Hasil ganti reviewer disimpan lokal agar tabel langsung menampilkan nama
  // baru, meski respons daftar proposal dari server belum ikut terbarui.
  const reviewerOverridesRef = useRef<
    Record<number, { name: string; assigned_at: string }>
  >({});

  const applyReviewerOverrides = useCallback((items: Proposal[]) => {
    return items.map((item) => {
      const override = reviewerOverridesRef.current[item.id];
      if (!override) return item;

      // Server sudah mengembalikan nama terbaru — override tidak diperlukan lagi.
      if (item.assigned_reviewer?.name === override.name) {
        delete reviewerOverridesRef.current[item.id];
        return item;
      }

      return { ...item, assigned_reviewer: override };
    });
  }, []);

  const loadProposals = useCallback(
    async (page = 1, search = "", status: StatusFilterValue = "ALL") => {
      setIsLoadingProposals(true);
      try {
        const statusParam: ProposalStatusFilterValue | undefined =
          status === "ALL" ? undefined : status;

        const response = await getAllProposals({
          page,
          search,
          status: statusParam,
        });

        // Fallback: jika backend belum menerapkan filter status,
        // pakai filter lokal agar UX tetap berfungsi.
        if (
          status !== "ALL" &&
          response.meta.totalData > 0 &&
          !isStatusFilteredResult(response.data, status)
        ) {
          const allItems = await loadAllProposalPages(search);
          const filteredItems = allItems.filter(
            (item) => normalizeStatus(item.status) === normalizeStatus(status),
          );

          const computedTotalItems = filteredItems.length;
          const computedTotalPages = Math.max(
            1,
            Math.ceil(computedTotalItems / ITEMS_PER_PAGE),
          );
          const safePage = Math.min(page, computedTotalPages);
          const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
          const pagedItems = filteredItems.slice(
            startIndex,
            startIndex + ITEMS_PER_PAGE,
          );

          setProposals(applyReviewerOverrides(pagedItems));
          setCurrentPage(safePage);
          setTotalPages(computedTotalPages);
          setTotalItems(computedTotalItems);
          return;
        }

        setProposals(applyReviewerOverrides(response.data));
        setCurrentPage(response.meta.currentPage);
        setTotalPages(response.meta.totalPages);
        setTotalItems(response.meta.totalData);
      } catch (err: unknown) {
        setError(getErrorMessage(err, "Gagal memuat daftar proposal."));
        setProposals([]);
        setCurrentPage(1);
        setTotalPages(1);
        setTotalItems(0);
      } finally {
        setIsLoadingProposals(false);
      }
    },
    [loadAllProposalPages, applyReviewerOverrides],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setCurrentPage(1);
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    setSelectedProposals([]);
    setAllSubmittedProposals([]);
  }, [debouncedSearch, statusFilter]);

  useEffect(() => {
    void loadProposals(currentPage, debouncedSearch, statusFilter);
  }, [currentPage, debouncedSearch, statusFilter, loadProposals]);

  const selectedIds = useMemo(
    () => new Set(selectedProposals.map((proposal) => proposal.id)),
    [selectedProposals],
  );

  const allSubmittedSelected =
    allSubmittedProposals.length > 0 &&
    allSubmittedProposals.every((proposal) => selectedIds.has(proposal.id));

  const toggleProposalSelection = (proposal: Proposal) => {
    if (!isPlottableStatus(proposal.status)) return;

    setSelectedProposals((prev) => {
      const exists = prev.some((item) => item.id === proposal.id);
      if (exists) {
        return prev.filter((item) => item.id !== proposal.id);
      }
      return [...prev, proposal];
    });
    setSuccessMessage(null);
    setError(null);
    setWarningMessage(null);
  };

  const toggleSelectAll = async () => {
    if (allSubmittedSelected) {
      setSelectedProposals([]);
      setAllSubmittedProposals([]);
      setSuccessMessage(null);
      setError(null);
      setWarningMessage(null);
      return;
    }

    setIsSelectingAll(true);
    setSuccessMessage(null);
    setError(null);
    setWarningMessage(null);

    try {
      const allItems = await loadAllProposalPages(
        debouncedSearch,
        statusFilter,
      );
      const submittedItems = allItems.filter((item) =>
        isPlottableStatus(item.status),
      );

      if (submittedItems.length === 0) {
        setWarningMessage(
          "Tidak ada proposal berstatus SUBMITTED / ADMIN_REVISION / ADMIN_VERIFIED untuk dipilih.",
        );
        setAllSubmittedProposals([]);
        return;
      }

      setAllSubmittedProposals(submittedItems);
      setSelectedProposals(submittedItems);
    } catch (err: unknown) {
      setError(
        getErrorMessage(err, "Gagal mengambil semua proposal untuk dipilih."),
      );
    } finally {
      setIsSelectingAll(false);
    }
  };

  const handlePageChange = (page: number) => {
    if (page <= 0 || page > totalPages || isLoadingProposals) return;
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Rekap hasil bulk (otomatis maupun ke reviewer tertentu): sukses →
  // "judul → reviewer", gagal → "#id: alasan".
  const applyBulkResult = useCallback(
    (res: BulkAssignReviewersResponse) => {
      const successDetails = res.data.success
        .map((item) => `${item.title} → ${item.reviewerName}`)
        .join("; ");

      setSuccessMessage(
        successDetails ? `${res.message} Berhasil: ${successDetails}` : res.message,
      );

      const failedDetails = res.data.failed
        .map((item) => `#${item.proposalId}: ${item.reason}`)
        .join("; ");

      if (failedDetails) {
        setWarningMessage(`Detail kegagalan: ${failedDetails}`);
      }

      // Hasil plotting massal adalah sumber terbaru — buang override lama.
      reviewerOverridesRef.current = {};

      void loadProposals(currentPage, debouncedSearch, statusFilter);

      setSelectedProposals([]);
      setAllSubmittedProposals([]);
    },
    [loadProposals, currentPage, debouncedSearch, statusFilter],
  );

  const handleBulkAssign = async () => {
    if (selectedProposals.length === 0) return;

    setError(null);
    setSuccessMessage(null);
    setWarningMessage(null);

    const proposalIds = selectedProposals
      .filter((proposal) => isPlottableStatus(proposal.status))
      .map((proposal) => proposal.id);

    if (proposalIds.length === 0) {
      setError(
        "Tidak ada proposal berstatus SUBMITTED / ADMIN_REVISION / ADMIN_VERIFIED yang dipilih.",
      );
      return;
    }

    setIsAssigning(true);
    try {
      const res = await bulkAssignProposalReviewers(proposalIds);
      applyBulkResult(res);
    } catch (err: unknown) {
      setError(
        getErrorMessage(
          err,
          "Terjadi kesalahan pada server saat plotting reviewer massal.",
        ),
      );
    } finally {
      setIsAssigning(false);
      setShowBulkConfirm(false);
    }
  };

  // Selesai dari modal "Plot ke Reviewer Tertentu".
  const handlePlotToReviewerCompleted = (res: BulkAssignReviewersResponse) => {
    setShowPlotToReviewer(false);
    setError(null);
    setWarningMessage(null);
    applyBulkResult(res);
  };

  const handleAssigned = (
    reviewer: { id: number; name: string },
    adminVerifier?: { id: number; name: string } | null,
  ) => {
    const target = pickingProposal;
    const assignedAt = new Date().toISOString();
    setPickingProposal(null);
    setSuccessMessage(
      adminVerifier
        ? `Reviewer ${reviewer.name} dan verifikator ${adminVerifier.name} berhasil ditugaskan untuk proposal ini.`
        : `Reviewer ${reviewer.name} berhasil diplot untuk proposal ini.`,
    );
    setError(null);

    if (target) {
      // Tampilkan nama reviewer baru di tabel tanpa menunggu reload.
      reviewerOverridesRef.current[target.id] = {
        name: reviewer.name,
        assigned_at: assignedAt,
      };
      setProposals((prev) => applyReviewerOverrides(prev));
    }

    // Perbarui dialog detail agar nama reviewer & verifikator langsung
    // tampil (adminVerifier undefined = verifikator tidak disentuh).
    setDetailProposal((prev) =>
      prev
        ? {
            ...prev,
            assigned_reviewer: {
              name: reviewer.name,
              assigned_at: assignedAt,
            },
            ...(adminVerifier !== undefined
              ? { admin_verifier: adminVerifier }
              : {}),
          }
        : prev,
    );

    void loadProposals(currentPage, debouncedSearch, statusFilter);
  };

  const handleReassigned = (
    reviewer: { id: number; name: string },
    adminVerifier?: { id: number; name: string } | null,
  ) => {
    const edited = editingProposal;
    setEditingProposal(null);
    setSuccessMessage(
      `Penugasan reviewer berhasil diubah menjadi ${reviewer.name}.`,
    );
    setError(null);

    if (edited) {
      const assignedAt = new Date().toISOString();

      // Simpan override agar baris tabel (termasuk setelah reload/pindah
      // halaman) langsung menampilkan reviewer yang baru dipilih.
      reviewerOverridesRef.current[edited.id] = {
        name: reviewer.name,
        assigned_at: assignedAt,
      };

      setProposals((prev) => applyReviewerOverrides(prev));
      setSelectedProposals((prev) => applyReviewerOverrides(prev));
      setAllSubmittedProposals((prev) => applyReviewerOverrides(prev));

      // Perbarui dialog detail agar nama reviewer & verifikator langsung
      // tampil (adminVerifier undefined = verifikator tidak disentuh).
      setDetailProposal((prev) =>
        prev && prev.id === edited.id
          ? {
              ...prev,
              assigned_reviewer: {
                name: reviewer.name,
                assigned_at: assignedAt,
              },
              ...(adminVerifier !== undefined
                ? { admin_verifier: adminVerifier }
                : {}),
            }
          : prev,
      );
    }

    void loadProposals(currentPage, debouncedSearch, statusFilter);
  };

  // Hanya verifikator administrasi yang berubah — pesan sukses harus
  // spesifik (bukan "reviewer diubah") dan daftar dimuat ulang.
  const handleAdminVerifierChanged = (
    adminVerifier: { id: number; name: string } | null,
  ) => {
    const edited = editingProposal;
    setEditingProposal(null);
    setSuccessMessage(
      "Penugasan verifikator administrasi berhasil diperbarui.",
    );
    setError(null);

    if (edited) {
      setDetailProposal((prev) =>
        prev && prev.id === edited.id
          ? { ...prev, admin_verifier: adminVerifier }
          : prev,
      );
    }

    void loadProposals(currentPage, debouncedSearch, statusFilter);
  };

  const handleCloseDetail = (open: boolean) => {
    if (open) return;
    setDetailProposal(null);
    setPickingProposal(null);
  };

  const selectedCount = selectedProposals.length;

  return (
    <div className="min-h-screen p-10">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-800">
          Plotting Reviewer
        </h1>
        <p className="text-sm text-gray-500">
          Penugasan reviewer dilakukan otomatis oleh sistem atau dipilih manual
          per proposal.
        </p>

        <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-700">
          Catatan: proposal berstatus{" "}
          <span className="font-semibold">SUBMITTED</span> /{" "}
          <span className="font-semibold">ADMIN_REVISION</span> /{" "}
          <span className="font-semibold">ADMIN_VERIFIED</span> bisa dipilih
          untuk plotting terpadu (reviewer + verifikator administrasi dalam
          satu aksi). Penugasan tetap bisa diubah setelahnya melalui ikon
          pensil pada kolom Aksi. Reviewer ilmiah baru menilai setelah
          proposal lolos verifikasi administrasi.
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {successMessage && (
        <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {successMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 2xl:grid-cols-[2fr_1fr]">
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
            <div className="flex items-center gap-2 rounded-lg border px-3 md:w-80">
              <Search size={16} className="text-gray-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul atau kategori proposal..."
                className="w-full border-0 bg-transparent py-2 text-sm outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as StatusFilterValue);
                setCurrentPage(1);
              }}
              className="h-9 rounded-lg border border-gray-300 px-3 text-sm"
            >
              {STATUS_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-gray-50 px-4 py-3 text-sm text-gray-600">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={allSubmittedSelected}
                onChange={() => void toggleSelectAll()}
                disabled={isAssigning || isSelectingAll}
              />
              <span>
                {isSelectingAll
                  ? "Memuat semua proposal siap plotting..."
                  : "Pilih semua proposal siap plotting (semua halaman)"}
              </span>
            </label>

            <span className="font-medium text-gray-500">
              {selectedCount} proposal dipilih
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500">
              <tr>
                <th className="px-4 py-4 text-left font-medium">
                  <span className="sr-only">Pilih</span>
                </th>
                <th className="px-4 py-4 text-left font-medium">
                  Judul Proposal
                </th>
                <th className="px-4 py-4 text-left font-medium">Bidang</th>
                <th className="px-4 py-4 text-left font-medium">Status</th>
                <th className="px-4 py-4 text-left font-medium">Reviewer</th>
                <th className="px-4 py-4 text-left font-medium">
                  Verifikator Administrasi
                </th>
                <th className="px-4 py-4 text-center font-medium">Aksi</th>
              </tr>
            </thead>

            <tbody>
              {isLoadingProposals ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-8 text-center text-gray-500"
                  >
                    Memuat proposal...
                  </td>
                </tr>
              ) : proposals.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-8 text-center text-gray-500"
                  >
                    Tidak ada proposal.
                  </td>
                </tr>
              ) : (
                proposals.map((proposal) => (
                  <ProposalReviewerRow
                    key={proposal.id}
                    proposal={proposal}
                    checked={selectedIds.has(proposal.id)}
                    disabled={isAssigning}
                    onToggle={toggleProposalSelection}
                    onShowDetail={() => setDetailProposal(proposal)}
                    onPickReviewer={() => setPickingProposal(proposal)}
                    onEditReviewer={() => setEditingProposal(proposal)}
                  />
                ))
              )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="border-t border-gray-200">
              <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-6 py-4">
                <p className="text-sm text-gray-600">
                  Menampilkan{" "}
                  <span className="font-semibold">
                    {Math.min(
                      (currentPage - 1) * ITEMS_PER_PAGE + 1,
                      totalItems,
                    )}
                  </span>{" "}
                  hingga{" "}
                  <span className="font-semibold">
                    {Math.min(currentPage * ITEMS_PER_PAGE, totalItems)}
                  </span>{" "}
                  dari <span className="font-semibold">{totalItems}</span>{" "}
                  proposal
                </p>

                <p className="text-sm text-gray-500">
                  Halaman <span className="font-semibold">{currentPage}</span>{" "}
                  dari <span className="font-semibold">{totalPages}</span>
                </p>
              </div>

              <div className="flex justify-center px-6 py-4">
                <Pagination
                  page={currentPage}
                  totalPages={totalPages}
                  onPageChange={handlePageChange}
                  isLoading={isLoadingProposals}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex min-w-[280px] flex-col justify-between rounded-2xl border border-gray-100 bg-white p-6 shadow">
          <div>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="mb-1 font-semibold text-gray-800">
                  Ringkasan Plotting
                </h2>
                <p className="text-sm text-gray-500">
                  {selectedCount > 0
                    ? "Proposal yang dipilih akan diproses sekaligus."
                    : "Pilih proposal siap plotting (SUBMITTED / ADMIN_REVISION / ADMIN_VERIFIED) dari tabel di sebelah kiri."}
                </p>
              </div>

              {selectedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedProposals([])}
                  className="text-sm font-medium text-gray-500 hover:text-gray-700"
                >
                  Hapus pilihan
                </button>
              )}
            </div>

            <div className="mb-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">Total dipilih</span>
                <span className="text-lg font-semibold text-gray-800">
                  {selectedCount}
                </span>
              </div>
              <p className="mt-2 text-xs text-gray-500">
                Hanya proposal berstatus SUBMITTED / ADMIN_REVISION /
                ADMIN_VERIFIED yang akan dikirim ke endpoint bulk plotting.
              </p>
            </div>

            <div className="max-h-[420px] space-y-3 overflow-auto pr-1">
              {selectedProposals.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 px-4 py-10 text-center text-gray-400">
                  <Inbox size={40} className="mb-3" />
                  <p className="text-sm">
                    Belum ada proposal yang dipilih untuk plotting massal.
                  </p>
                </div>
              ) : (
                selectedProposals.map((proposal) => (
                  <div
                    key={proposal.id}
                    className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-gray-400">
                          {formatProposalCode(proposal.id)}
                        </p>
                        <h3 className="line-clamp-2 text-sm font-semibold text-gray-800">
                          {proposal.title}
                        </h3>
                      </div>

                      <span className="rounded-full bg-orange-100 px-2.5 py-1 text-[11px] font-medium text-orange-700">
                        {proposal.status}
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-gray-500">
                      {proposal.faculty || "-"}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-6 space-y-3">
            {warningMessage && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">
                {warningMessage}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowBulkConfirm(true)}
              disabled={isAssigning || selectedCount === 0}
              className={`w-full rounded-lg px-4 py-2 text-white ${
                isAssigning || selectedCount === 0
                  ? "cursor-not-allowed bg-blue-300"
                  : "bg-blue-600 hover:bg-blue-700"
              }`}
            >
              {isAssigning ? "Memproses..." : "Plotting Reviewer Massal"}
            </button>

            <button
              type="button"
              onClick={() => setShowPlotToReviewer(true)}
              disabled={isAssigning || selectedCount === 0}
              className={`w-full rounded-lg border px-4 py-2 font-semibold ${
                isAssigning || selectedCount === 0
                  ? "cursor-not-allowed border-gray-200 bg-gray-50 text-gray-400"
                  : "border-blue-600 bg-white text-blue-600 hover:bg-blue-50"
              }`}
            >
              Plot ke Reviewer Tertentu
            </button>

            <p className="text-xs text-gray-500">
              Setelah proses berhasil, daftar proposal akan dimuat ulang dan
              pilihan yang sudah diproses akan dibersihkan.
            </p>
          </div>
        </div>
      </div>

      <Dialog
        open={detailProposal !== null}
        onOpenChange={handleCloseDetail}
      >
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto sm:max-w-2xl">
          {detailProposal && (
            <>
              <DialogHeader>
                <DialogTitle className="pr-6 text-left leading-snug">
                  {detailProposal.title}
                </DialogTitle>
                <DialogDescription>
                  Detail proposal dan informasi penugasan reviewer
                </DialogDescription>
              </DialogHeader>

              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-gray-400">
                    Peneliti
                  </dt>
                  <dd className="text-sm text-gray-700">
                    {detailProposal.user?.name ||
                      detailProposal.nama_ketua ||
                      "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-gray-400">
                    NIDN/NIP
                  </dt>
                  <dd className="text-sm text-gray-700">
                    {detailProposal.user?.nidn_nip ||
                      detailProposal.nidn_ketua ||
                      "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-gray-400">
                    Fakultas / Bidang
                  </dt>
                  <dd className="text-sm text-gray-700">
                    {detailProposal.faculty || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-gray-400">
                    Skema
                  </dt>
                  <dd className="text-sm text-gray-700">
                    {detailProposal.skema || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-gray-400">
                    Status
                  </dt>
                  <dd className="text-sm text-gray-700">
                    {detailProposal.status}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-gray-400">
                    Anggaran
                  </dt>
                  <dd className="text-sm text-gray-700">
                    Rp{" "}
                    {detailProposal.funding_request_amount.toLocaleString(
                      "id-ID",
                    )}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs uppercase tracking-wide text-gray-400">
                    Reviewer saat ini
                  </dt>
                  <dd className="text-sm text-gray-700">
                    {detailProposal.assigned_reviewer?.name ||
                      detailProposal.reviews?.[0]?.reviewer?.name ||
                      "Belum terplot"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs uppercase tracking-wide text-gray-400">
                    Verifikator Administrasi
                  </dt>
                  <dd className="text-sm text-gray-700">
                    {detailProposal.admin_verifier?.name || "Belum ditugaskan"}
                  </dd>
                </div>
              </dl>

              {detailProposal.abstrak && (
                <div>
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
                    Abstrak
                  </h3>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-700">
                    {detailProposal.abstrak}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                {detailProposal.proposal_file_path && (
                  <a
                    href={detailProposal.proposal_file_path}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-600 hover:border-blue-300 hover:text-blue-600"
                  >
                    File Proposal
                  </a>
                )}
                {detailProposal.rab_file_path && (
                  <a
                    href={detailProposal.rab_file_path}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-600 hover:border-blue-300 hover:text-blue-600"
                  >
                    File RAB
                  </a>
                )}
              </div>

              <section className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-gray-800">
                      Penugasan Reviewer &amp; Verifikator Administrasi
                    </h3>
                    <p className="mt-1 text-xs text-gray-500">
                      {detailProposal.assigned_reviewer ||
                      detailProposal.admin_verifier
                        ? "Penugasan sudah tersimpan dan dapat diubah kapan saja."
                        : "Pilih reviewer aktif untuk menugaskan proposal ini."}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {detailProposal.assigned_reviewer && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 px-3 py-2 text-sm font-medium text-gray-600">
                        Reviewer: {detailProposal.assigned_reviewer.name}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 px-3 py-2 text-sm font-medium text-gray-600">
                      Verifikator:{" "}
                      {detailProposal.admin_verifier?.name ||
                        "Belum ditugaskan"}
                    </span>
                    {isPlottableStatus(detailProposal.status) ||
                    detailProposal.assigned_reviewer ||
                    detailProposal.admin_verifier ? (
                      <button
                        type="button"
                        onClick={() => setEditingProposal(detailProposal)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
                      >
                        <Pencil size={15} />
                        Edit Penugasan
                      </button>
                    ) : null}
                  </div>
                </div>

                {!detailProposal.assigned_reviewer &&
                !detailProposal.admin_verifier &&
                isPlottableStatus(detailProposal.status) ? (
                  <button
                    type="button"
                    onClick={() => setPickingProposal(detailProposal)}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    Pilih Reviewer
                  </button>
                ) : null}

                <p className="mt-3 text-xs text-gray-500">
                  Penugasan dapat diubah melalui tombol Edit Penugasan.
                  Verifikator yang ditugaskan tetap harus mengklaim sendiri
                  proposal ini; tanpa pilihan verifikator, proposal masuk
                  antrean klaim bebas.
                </p>
              </section>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={showBulkConfirm}
        onOpenChange={setShowBulkConfirm}
        title="Plotting reviewer massal?"
        description={
          <>
            <span className="font-medium text-gray-700">
              {selectedCount} proposal
            </span>{" "}
            akan ditugaskan reviewer secara otomatis oleh sistem. Penugasan
            masih dapat diubah melalui tombol Edit Penugasan bila diperlukan.
          </>
        }
        confirmLabel="Ya, Plot Massal"
        cancelLabel="Batal"
        isLoading={isAssigning}
        onConfirm={() => void handleBulkAssign()}
        variant="default"
      />

      <ReviewerPickerModal
        open={pickingProposal !== null}
        proposalId={pickingProposal?.id ?? 0}
        proposalTitle={pickingProposal?.title ?? ""}
        onOpenChange={(open) => {
          if (!open) setPickingProposal(null);
        }}
        onAssigned={handleAssigned}
      />

      <EditReviewerModal
        open={editingProposal !== null}
        proposal={editingProposal}
        onOpenChange={(open) => {
          if (!open) setEditingProposal(null);
        }}
        onReassigned={handleReassigned}
        onAdminVerifierChanged={handleAdminVerifierChanged}
      />

      <PlotToReviewerModal
        open={showPlotToReviewer}
        proposals={selectedProposals.filter((proposal) =>
          isPlottableStatus(proposal.status),
        )}
        onOpenChange={setShowPlotToReviewer}
        onCompleted={handlePlotToReviewerCompleted}
      />
    </div>
  );
}
