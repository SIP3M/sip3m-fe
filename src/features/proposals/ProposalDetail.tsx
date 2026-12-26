import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileText,
  Info,
  ListChecks,
  Loader2,
  MessageSquare,
  DollarSign,
  Scale,
  Users2,
} from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  getProposalById,
  submitProposal,
  updateProposalStatus,
} from "./proposal.api";
import { Proposal } from "./proposal.types";
import SideTracks from "./components/SideTracks";
import { usePermission } from "@/features/auth/usePermission";
import { useAuthStore } from "@/features/auth/auth.store";
import { revokeAdminVerification } from "@/features/admin-verification/adminVerification.api";
import { PERMISSIONS } from "@/constant/permissions";
import { getKetuaNama, getKetuaNidn, isKetuaDiffFromUploader } from "@/utils/proposal";

type FeedbackState = {
  type: "success" | "error";
  message: string;
} | null;

type TabKey = "informasi" | "tim" | "dokumen" | "riwayat" | "review";

const formatCurrencyIDR = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);

const getErrorMessage = (err: unknown, fallback: string) => {
  if (axios.isAxiosError(err)) {
    return err.response?.data?.message || err.message || fallback;
  }
  if (err instanceof Error) return err.message;
  return fallback;
};

const statusBadgeMap: Record<string, string> = {
  REVIEW: "bg-yellow-100 text-yellow-700",
  UNDER_REVIEW: "bg-yellow-100 text-yellow-700",
  SUBMITTED: "bg-orange-100 text-orange-600",
  APPROVED: "bg-green-100 text-green-600",
  ACCEPTED: "bg-green-100 text-green-600",
  DRAFT: "bg-gray-100 text-gray-500",
  REVISION: "bg-red-100 text-red-600",
  REJECTED: "bg-red-100 text-red-700",
  ADMIN_VERIFIED: "bg-blue-100 text-blue-700",
  ADMIN_REVISION: "bg-amber-100 text-amber-700",
  REVIEW_DONE: "bg-indigo-100 text-indigo-700",
};

const getStatusKey = (status: string) =>
  status
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

const getStatusLabel = (status: string) => {
  const key = getStatusKey(status);

  const statusLabel: Record<string, string> = {
    REVIEW: "Review",
    UNDER_REVIEW: "Under Review",
    SUBMITTED: "Submitted",
    APPROVED: "Approved",
    ACCEPTED: "Approved",
    ADMIN_VERIFIED: "Admin Verified",
  ADMIN_REVISION: "Revisi Administrasi",
    DRAFT: "Draft",
    REVISION: "Revision",
    REJECTED: "Rejected",
    REVIEW_DONE: "Menunggu Keputusan",
  };

  return statusLabel[key] || status;
};

const formatSkemaLabel = (value?: string | null) => {
  if (!value) return "-";
  return value
    .toLowerCase()
    .split(/[_-]+/g)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

const formatDateISO = (value?: string | null) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toISOString().split("T")[0];
};

const formatTimelineDate = (value?: string | null) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

// ─── Kartu dokumen proposal ──────────────────────────────────────────────────
const DocumentCard = ({
  ext,
  title,
  size,
  href,
}: {
  ext: string;
  title: string;
  size: string;
  href: string;
}) => {
  const isPdf = ext.toLowerCase() === "pdf";
  const isXlsx = ["xlsx", "xls"].includes(ext.toLowerCase());
  const badgeClass = isPdf
    ? "bg-red-50 text-red-600 border-red-200"
    : isXlsx
    ? "bg-green-50 text-green-600 border-green-200"
    : "bg-gray-50 text-gray-600 border-gray-200";

  return (
    <div className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className={`flex h-8 w-8 items-center justify-center rounded-full border ${badgeClass}`}>
            <FileText size={14} />
          </span>
          <div>
            <p className="text-sm font-medium text-gray-800">{title}</p>
            <p className="text-[11px] text-gray-500">{size}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-gray-400">Preview</span>
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="text-gray-400 hover:text-gray-600 transition-colors"
            title="Preview dokumen"
          >
            <Eye size={14} />
          </a>
          <a
            href={href}
            download
            className="text-gray-400 hover:text-gray-600 transition-colors"
            title="Unduh dokumen"
          >
            <Download size={14} />
          </a>
        </div>
      </div>
    </div>
  );
};

// ─── Review notes parser (mirrors ReviewDetailPage serialize/deserialize) ───────
type ParsedReviewNotes = {
  comments: {
    perumusan: string;
    tinjauan: string;
    metode: string;
    anggaran: string;
    luaran: string;
  };
  decisionOpt: "APPROVED" | "REVISION_MINOR" | "REVISION_MAJOR" | "REJECTED" | "";
  generalNotes: string;
};

const parseReviewNotes = (serialized: string | null | undefined): ParsedReviewNotes => {
  const result: ParsedReviewNotes = {
    comments: { perumusan: "", tinjauan: "", metode: "", anggaran: "", luaran: "" },
    decisionOpt: "",
    generalNotes: "",
  };
  if (!serialized) return result;
  const parts = serialized.split(/^--- (CATATAN INDIKATOR|KEPUTUSAN OPTION|CATATAN TAMBAHAN REVIEWER) ---$/m);
  for (let i = 1; i < parts.length; i += 2) {
    const name = parts[i];
    const content = parts[i + 1] ? parts[i + 1].trim() : "";
    if (name === "CATATAN INDIKATOR") {
      const pick = (label: string) => {
        const m = content.match(new RegExp(`${label}:\\s*(.*)`));
        if (!m) return "";
        const v = m[1].trim();
        return v === "-" ? "" : v;
      };
      result.comments.perumusan = pick("Perumusan Masalah");
      result.comments.tinjauan = pick("Tinjauan Pustaka");
      result.comments.metode = pick("Metode Penelitian");
      result.comments.anggaran = pick("Kelayakan Anggaran");
      result.comments.luaran = pick("Luaran & Kontribusi");
    } else if (name === "KEPUTUSAN OPTION") {
      if (
        content === "ACCEPTED" ||
        content === "APPROVED" ||
        content === "REVISION_MINOR" ||
        content === "REVISION_MAJOR" ||
        content === "REJECTED"
      ) {
        result.decisionOpt = (content === "ACCEPTED" ? "APPROVED" : content) as ParsedReviewNotes["decisionOpt"];
      }
    } else if (name === "CATATAN TAMBAHAN REVIEWER") {
      result.generalNotes = content;
    }
  }
  if (parts.length <= 1) result.generalNotes = serialized.trim();
  return result;
};

const getRekomCardStyle = (decision: string) => {
  const d = decision.toUpperCase();
  if (d === "APPROVED" || d === "ACCEPTED" || d === "REVIEW_DONE") return "bg-green-50 border-green-200 text-green-800";
  if (d === "REJECTED") return "bg-red-50 border-red-200 text-red-800";
  if (d === "REVISION_MAJOR") return "bg-orange-50 border-orange-200 text-orange-800";
  // REVISION_MINOR default — matches screenshot mint green
  return "bg-[#e8f5e9] border-[#c8e6c9] text-green-900";
};

const INDICATOR_ROWS: { key: keyof ParsedReviewNotes["comments"]; label: string }[] = [
  { key: "perumusan", label: "Perumusan Masalah" },
  { key: "tinjauan", label: "Tinjauan Pustaka" },
  { key: "metode", label: "Metode Penelitian" },
  { key: "anggaran", label: "Kelayakan Anggaran" },
  { key: "luaran", label: "Luaran & Kontribusi" },
];

const TABS: { key: TabKey; label: string }[] = [
  { key: "informasi", label: "Informasi Proposal" },
  { key: "tim", label: "Tim Peneliti" },
  { key: "dokumen", label: "Dokumen Proposal" },
  { key: "riwayat", label: "Riwayat Status" },
  { key: "review", label: "Catatan Reviewer" },
];

export default function ProposalDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const proposalId = Number(id);
  const { hasPermission } = usePermission();
  const isAdmin = hasPermission(PERMISSIONS.PROPOSAL_STATUS);
  const currentRole = useAuthStore((state) =>
    (state.user?.roles as unknown as { roles?: string } | undefined)?.roles,
  );

  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmittingProposal, setIsSubmittingProposal] = useState(false);
  const [isDeciding, setIsDeciding] = useState(false);
  const [isRevokingAdmin, setIsRevokingAdmin] = useState(false);
  const [decisionNotes, setDecisionNotes] = useState("");
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab") as TabKey | null;
  const [activeTab, setActiveTab] = useState<TabKey>(
    tabParam && ["informasi", "tim", "dokumen", "riwayat", "review"].includes(tabParam)
      ? tabParam
      : "informasi",
  );

  useEffect(() => {
    if (tabParam && ["informasi", "tim", "dokumen", "riwayat", "review"].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (key: TabKey) => {
    setActiveTab(key);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", key);
        return next;
      },
      { replace: true },
    );
  };

  const loadProposal = async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setIsLoading(true);
    setFeedback(null);

    try {
      const res = await getProposalById(proposalId);
      setProposal(res.data);
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: getErrorMessage(err, "Gagal memuat detail proposal."),
      });
    } finally {
      if (!opts?.silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!Number.isInteger(proposalId) || proposalId <= 0) {
      setFeedback({ type: "error", message: "ID proposal tidak valid." });
      setIsLoading(false);
      return;
    }

    void loadProposal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proposalId]);

  const statusKey = useMemo(
    () => getStatusKey(proposal?.status || ""),
    [proposal?.status],
  );

  const isTerminal = statusKey === "ACCEPTED" || statusKey === "REJECTED";
  const isRevision =
    !isTerminal &&
    (statusKey === "REVISION" || proposal?.review_side === "REVISION");
  const isAdminRevision =
    !isTerminal &&
    (statusKey === "ADMIN_REVISION" ||
      proposal?.admin_side === "NEEDS_RESUBMIT");
  const isDraft = statusKey === "DRAFT";
  const isDosen = hasPermission(PERMISSIONS.PROPOSAL_SAYA);
  const canEditRevise =
    isDosen && (isDraft || isRevision || isAdminRevision);
  const isUnderReview = statusKey === "REVIEW" || statusKey === "UNDER_REVIEW";
  const isPlottableStatus =
    !isTerminal &&
    ["SUBMITTED", "ADMIN_REVISION", "REVISION", "ADMIN_VERIFIED"].includes(
      statusKey,
    );

  const latestReview = useMemo(
    () =>
      proposal?.reviews && proposal.reviews.length > 0
        ? proposal.reviews[0]
        : null,
    [proposal?.reviews],
  );

  const tahunProposal = useMemo(() => {
    if (!proposal?.submitted_at) return "-";
    return new Date(proposal.submitted_at).getFullYear();
  }, [proposal?.submitted_at]);

  const timelineItems = useMemo(() => {
    if (!proposal) return [];
    const items: Array<{
      date: string;
      title: string;
      desc: string;
      dotClass: string;
    }> = [];

    items.push({
      date: formatTimelineDate(proposal.created_at),
      title: "Proposal Diajukan",
      desc: "Disimpan sebagai draft oleh dosen pengusul",
      dotClass: "border-gray-300 bg-gray-200",
    });

    if (proposal.submitted_at) {
      items.push({
        date: formatTimelineDate(proposal.submitted_at),
        title: "Proposal Diajukan ke LPPM",
        desc: "Dikirim ke LPPM untuk verifikasi administratif",
        dotClass: "border-blue-500 bg-blue-100",
      });
    }

    if (latestReview) {
      items.push({
        date: formatTimelineDate(latestReview.created_at),
        title: "Proses Review Dimulai",
        desc: `Direview oleh Reviewer ${
          latestReview.reviewer?.name || "yang ditunjuk LPPM"
        }`,
        dotClass: "border-yellow-500 bg-yellow-100",
      });
    }

    return items;
  }, [proposal, latestReview]);

  const handleEditProposal = () => {
    if (!proposal) return;
    navigate(`/dosen-dashboard/proposals/${proposal.id}/edit`, {
      state: { proposal },
    });
  };

  const handleSubmitProposal = async () => {
    if (!proposal) return;

    const confirmed = window.confirm(
      `Submit ulang proposal "${proposal.title}"? Proposal akan dikirim kembali ke reviewer.`,
    );
    if (!confirmed) return;

    setIsSubmittingProposal(true);
    setFeedback(null);

    try {
      const res = await submitProposal(proposal.id);
      setFeedback({ type: "success", message: res.message });
      setProposal(res.data);
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: getErrorMessage(err, "Gagal melakukan submit ulang proposal."),
      });
    } finally {
      setIsSubmittingProposal(false);
    }
  };

  const handleRevokeAdminVerification = async () => {
    if (!proposal) return;
    if (
      !window.confirm(
        "Tarik kembali verifikasi administrasi proposal ini? Proposal akan kembali ke antrean verifikasi.",
      )
    ) {
      return;
    }

    setIsRevokingAdmin(true);
    setFeedback(null);

    try {
      const res = await revokeAdminVerification(proposal.id);
      await loadProposal({ silent: true });
      setFeedback({ type: "success", message: res.message });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: getErrorMessage(err, "Gagal menarik verifikasi administrasi."),
      });
    } finally {
      setIsRevokingAdmin(false);
    }
  };

  const handleAdminDecision = async (status: "ACCEPTED" | "REJECTED") => {
    if (!proposal) return;

    const confirmMessage =
      status === "ACCEPTED"
        ? `Terima proposal "${proposal.title}" secara FINAL (Diterima)? Proyek pengabdian dan 4 milestone akan dibuat otomatis.`
        : `Tolak proposal "${proposal.title}" secara FINAL (Ditolak)? Proposal tidak dapat direview ulang.`;
    if (!window.confirm(confirmMessage)) return;

    setIsDeciding(true);
    setFeedback(null);

    try {
      const res = await updateProposalStatus(proposal.id, {
        status,
        notes: decisionNotes.trim() || undefined,
      });
      await loadProposal({ silent: true });
      setDecisionNotes("");
      setFeedback({ type: "success", message: res.message });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        message: getErrorMessage(err, "Gagal menyimpan keputusan."),
      });
    } finally {
      setIsDeciding(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 p-8">
        <div className="h-6 w-56 animate-pulse rounded bg-gray-200" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="h-28 animate-pulse rounded-xl bg-gray-200" />
          <div className="h-28 animate-pulse rounded-xl bg-gray-200" />
          <div className="h-28 animate-pulse rounded-xl bg-gray-200" />
          <div className="h-28 animate-pulse rounded-xl bg-gray-200" />
        </div>
      </div>
    );
  }

  if (!proposal) {
    return (
      <div className="space-y-4 p-8">
        {feedback && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {feedback.message}
          </div>
        )}
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
        >
          Kembali
        </button>
      </div>
    );
  }

  const dosenNames = (proposal.dosen_terlibat || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const dosenNidns = (proposal.nidn_dosen_terlibat || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const dosenRows = Math.max(dosenNames.length, dosenNidns.length);

  const anggotaNames = (proposal.nama_anggota || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const anggotaNims = (proposal.nim_anggota || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const anggotaRows = Math.max(anggotaNames.length, anggotaNims.length);

  const proposalCode = `PROP-${String(proposal.id).padStart(3, "0")}`;
  const ketuaNama = getKetuaNama(proposal as unknown as { nama_ketua?: string | null; nidn_ketua?: string | null; user?: { name: string; nidn_nip?: string | null } | null });
  const ketuaNidn = getKetuaNidn(proposal as unknown as { nama_ketua?: string | null; nidn_ketua?: string | null; user?: { name: string; nidn_nip?: string | null } | null });
  const ketuaDiff = isKetuaDiffFromUploader(proposal as unknown as { nama_ketua?: string | null; nidn_ketua?: string | null; user?: { name: string; nidn_nip?: string | null } | null });

  return (
    <div className="space-y-6 p-8">
      {isUnderReview && (
        <div className="flex items-start gap-3 rounded-xl border border-yellow-200 bg-yellow-50 px-5 py-4">
          <Clock size={18} className="mt-0.5 flex-shrink-0 text-yellow-600" />
          <div>
            <h3 className="text-sm font-bold text-yellow-800">
              Sedang Direview oleh Reviewer LPPM
            </h3>
            <p className="mt-0.5 text-xs text-yellow-700">
              Proposal tidak dapat diedit selama proses review berlangsung.
            </p>
          </div>
        </div>
      )}

      {isAdminRevision && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4">
          <Clock size={18} className="mt-0.5 flex-shrink-0 text-amber-600" />
          <div>
            <h3 className="text-sm font-bold text-amber-800">
              Perlu Revisi Administrasi
            </h3>
            <p className="mt-0.5 text-xs text-amber-700">
              {proposal?.adminVerifications?.[0]?.catatan
                ? `Catatan verifikator: ${proposal.adminVerifications[0].catatan}`
                : "Lengkapi berkas administrasi sesuai ketentuan LPPM."}
            </p>
            <p className="mt-1 text-xs text-amber-700">
              Perbaiki berkas lalu kirim ulang dari halaman Proposal Saya —
              proposal akan masuk kembali ke antrean verifikasi administrasi.
            </p>
          </div>
        </div>
      )}

      {currentRole === "KETUA_LPPM" && statusKey === "ADMIN_VERIFIED" && (
        <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-emerald-800">
              Sudah Lolos Verifikasi Administrasi
            </h3>
            <p className="mt-0.5 text-xs text-emerald-700">
              Bila ditemukan masalah berkas, tarik kembali verifikasi agar
              proposal diperiksa ulang oleh Reviewer Administrasi.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleRevokeAdminVerification()}
            disabled={isRevokingAdmin}
            className="self-start rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-60"
          >
            {isRevokingAdmin ? "Memproses..." : "Tarik Kembali Verifikasi"}
          </button>
        </div>
      )}

      {statusKey === "REVIEW_DONE" && (
        <div className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-4">
          <Scale size={18} className="mt-0.5 flex-shrink-0 text-indigo-600" />
          <div>
            <h3 className="text-sm font-bold text-indigo-800">
              Review Selesai — Menunggu Keputusan Akhir
            </h3>
            <p className="mt-0.5 text-xs text-indigo-700">
              {isAdmin
                ? "Reviewer merekomendasikan proposal ini LAYAK DIDANAI. Silakan ambil keputusan akhir (Diterima/Tolak) melalui panel di bawah."
                : "Reviewer merekomendasikan proposal ini LAYAK DIDANAI. Keputusan akhir (Diterima/Tolak) menunggu persetujuan Ketua LPPM."}
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-lg px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border border-green-200 bg-green-50 text-green-700"
              : "border border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                statusBadgeMap[statusKey] || "bg-gray-100 text-gray-600"
              }`}
            >
              {getStatusLabel(proposal.status).toUpperCase()}
            </span>
            <span className="text-xs text-gray-400">{proposalCode}</span>
            {/* Dua track keputusan independen (review paralel) */}
            <SideTracks
              adminSide={proposal.admin_side}
              reviewSide={proposal.review_side}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={proposal.proposal_file_path || "#"}
              target="_blank"
              rel="noreferrer"
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                proposal.proposal_file_path
                  ? "border-gray-300 text-gray-700 hover:bg-gray-50"
                  : "pointer-events-none border-gray-200 bg-gray-100 text-gray-400"
              }`}
            >
              <Download size={14} />
              Download Proposal
            </a>

            <a
              href={proposal.rab_file_path || "#"}
              target="_blank"
              rel="noreferrer"
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                proposal.rab_file_path
                  ? "border-gray-300 text-gray-700 hover:bg-gray-50"
                  : "pointer-events-none border-gray-200 bg-gray-100 text-gray-400"
              }`}
            >
              <Download size={14} />
              Download RAB
            </a>
          </div>
        </div>

        <h2 className="mt-4 text-xl font-bold text-gray-900">
          {proposal.title}
        </h2>

        <div className="mt-5 grid grid-cols-1 gap-x-6 gap-y-4 border-t border-gray-100 pt-5 sm:grid-cols-2 md:grid-cols-3">
          <div>
            <p className="text-xs text-gray-400">Nomor Proposal</p>
            <p className="mt-1 text-sm font-semibold text-gray-800">
              {proposalCode}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-400">Tanggal Pengajuan</p>
            <p className="mt-1 text-sm font-semibold text-gray-800">
              {formatDateISO(proposal.submitted_at)}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-400">Skema Penelitian</p>
            <p className="mt-1 text-sm font-semibold text-gray-800">
              {formatSkemaLabel(proposal.skema)}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-400">Sumber Pendanaan</p>
            <p className="mt-1 text-sm font-semibold text-gray-800">
              {proposal.sumber_pendanaan || "-"}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-400">Ketua Peneliti</p>
            <p className="mt-1 text-sm font-semibold text-gray-800" title={ketuaDiff ? `Pengusul akun: ${proposal.user?.name ?? "-"}` : undefined}>
              {ketuaNama} <span className="font-normal text-gray-500">({ketuaNidn})</span>
            </p>
            {ketuaDiff && (
              <p className="text-[11px] text-gray-400">Pengusul akun: {proposal.user?.name ?? "-"}</p>
            )}
          </div>

          <div>
            <p className="text-xs text-gray-400">Nominal Pengajuan</p>
            <p className="mt-1 text-sm font-semibold text-gray-800">
              {formatCurrencyIDR(proposal.funding_request_amount || 0)}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-400">Tahun Anggaran</p>
            <p className="mt-1 text-sm font-semibold text-gray-800">
              {tahunProposal}
            </p>
          </div>
        </div>
      </div>

      {/* Panel keputusan akhir — hanya Ketua LPPM, saat status REVIEW_DONE */}
      {isAdmin && statusKey === "REVIEW_DONE" && (
        <div className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-100 pb-3">
            <div className="flex items-center gap-2">
              <Scale size={16} className="text-indigo-600" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-indigo-700">
                Keputusan Akhir — Ketua LPPM
              </h3>
            </div>
            <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
              Menunggu Keputusan
            </span>
          </div>

          {proposal.admin_side && proposal.admin_side !== "LOLOS" && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
              <p>
                <strong>Perhatian:</strong>{" "}
                {proposal.admin_side === "NEEDS_RESUBMIT"
                  ? "Verifikasi administrasi masih berstatus Perlu Perbaikan."
                  : "Verifikasi administrasi masih Menunggu."}{" "}
                Anda tetap dapat mengambil keputusan akhir karena reviewer ilmiah
                sudah merekomendasikan layak didanai.
              </p>
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                Rekomendasi Reviewer
              </p>
              <p className="mt-1 text-sm font-bold text-emerald-600">
                Layak Didanai
              </p>
              <p className="mt-1 text-xs text-gray-500">
                {latestReview?.reviewer?.name
                  ? `Reviewer: ${latestReview.reviewer.name}`
                  : "Reviewer LPPM"}
                {latestReview?.rekomendasi_akhir
                  ? ` — ${latestReview.rekomendasi_akhir}`
                  : ""}
              </p>
              <p className="mt-2 text-xs text-gray-500">
                Keputusan final (Diterima/Tolak) berada di tangan Ketua LPPM.
              </p>
            </div>

            <div>
              <label
                htmlFor="admin-decision-notes"
                className="text-xs font-semibold uppercase tracking-wide text-gray-400"
              >
                Catatan Keputusan (opsional)
              </label>
              <textarea
                id="admin-decision-notes"
                value={decisionNotes}
                onChange={(e) => setDecisionNotes(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder="Catatan keputusan untuk dosen pengusul..."
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
              <p className="mt-1 text-right text-[11px] text-gray-400">
                {decisionNotes.length}/500
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={isDeciding}
              onClick={() => void handleAdminDecision("ACCEPTED")}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isDeciding ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <CheckCircle2 size={16} />
              )}
              Terima (Diterima)
            </button>
            <button
              type="button"
              disabled={isDeciding}
              onClick={() => void handleAdminDecision("REJECTED")}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isDeciding ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <AlertTriangle size={16} />
              )}
              Tolak (Ditolak)
            </button>
          </div>

          <p className="mt-3 text-xs text-gray-500">
            Keputusan bersifat final. Proposal yang <strong>Diterima</strong>{" "}
            otomatis membuat proyek pengabdian &amp; 4 milestone; proposal yang{" "}
            <strong>Ditolak</strong> tidak dapat direview ulang.
          </p>
        </div>
      )}

      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleTabChange(tab.key)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
                activeTab === tab.key
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mt-6">
          {activeTab === "informasi" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-5 border-b border-gray-100 pb-5 md:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                    Judul Proposal
                  </p>
                  <p className="mt-1 text-sm text-gray-800">{proposal.title}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                    Skema Penelitian / Hibah
                  </p>
                  <p className="mt-1 text-sm text-gray-800">
                    {formatSkemaLabel(proposal.skema)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 border-b border-gray-100 pb-5 md:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                    Sumber Pendanaan
                  </p>
                  <p className="mt-1 text-sm text-gray-800">
                    {proposal.sumber_pendanaan || "-"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                    Instansi Pemberi Dana
                  </p>
                  <p className="mt-1 text-sm text-gray-800">
                    {proposal.instansi || "-"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 border-b border-gray-100 pb-5 md:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                    Nominal Pengajuan Dana
                  </p>
                  <p className="mt-1 text-sm text-gray-800">
                    {formatCurrencyIDR(proposal.funding_request_amount || 0)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                    Sumber Data Penelitian
                  </p>
                  <p className="mt-1 text-sm text-gray-800">
                    {proposal.sumber_data_penelitian || "-"}
                  </p>
                </div>
              </div>

              <div className="border-b border-gray-100 pb-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                  Abstrak / Deskripsi Penelitian
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">
                  {proposal.abstrak || "-"}
                </p>
              </div>

              <div className="border-b border-gray-100 pb-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                  Tujuan Penelitian
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">
                  {proposal.tujuan_penelitian || "-"}
                </p>
              </div>

              <div className="border-b border-gray-100 pb-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                  Metode Penelitian
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">
                  {proposal.metode_penelitian || "-"}
                </p>
              </div>

              <div className="border-b border-gray-100 pb-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                  Detail Sumber Data Penelitian
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">
                  {proposal.detail_sumber_penelitian || "-"}
                </p>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
                <Info size={16} className="mt-0.5 flex-shrink-0 text-blue-600" />
                <p className="text-xs text-blue-700">
                  Data ditampilkan sesuai proposal yang telah diajukan. Hubungi
                  LPPM jika ada ketidaksesuaian.
                </p>
              </div>
            </div>
          )}

          {activeTab === "tim" && (
            <div className="space-y-6">
              <div>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-800">
                  <Users2 size={16} className="text-gray-400" />
                  Kelompok Dosen Terlibat
                </h3>

                {dosenRows === 0 ? (
                  <p className="text-sm text-gray-500">
                    Tidak ada data dosen terlibat.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-gray-100">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 text-left text-xs uppercase text-gray-400">
                        <tr>
                          <th className="px-4 py-3 font-medium">No</th>
                          <th className="px-4 py-3 font-medium">NIDN</th>
                          <th className="px-4 py-3 font-medium">Nama Dosen</th>
                          <th className="px-4 py-3 text-right font-medium">
                            Peran
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {Array.from({ length: dosenRows }).map((_, i) => (
                          <tr key={i} className="border-t border-gray-100">
                            <td className="px-4 py-3 text-gray-500">{i + 1}</td>
                            <td className="px-4 py-3 text-gray-500">
                              {dosenNidns[i] || "-"}
                            </td>
                            <td className="px-4 py-3 font-medium text-gray-800">
                              {dosenNames[i] || "-"}
                            </td>
                            <td className="px-4 py-3 text-right text-gray-500">
                              {i === 0 ? "Ketua Peneliti" : "Anggota Peneliti"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-800">
                  <Users2 size={16} className="text-gray-400" />
                  Kelompok Anggota / Mahasiswa
                </h3>

                {anggotaRows === 0 ? (
                  <p className="text-sm text-gray-500">
                    Tidak ada data anggota.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-gray-100">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 text-left text-xs uppercase text-gray-400">
                        <tr>
                          <th className="px-4 py-3 font-medium">No</th>
                          <th className="px-4 py-3 font-medium">NIM</th>
                          <th className="px-4 py-3 font-medium">
                            Nama Anggota
                          </th>
                          <th className="px-4 py-3 text-right font-medium">
                            Peran
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {Array.from({ length: anggotaRows }).map((_, i) => (
                          <tr key={i} className="border-t border-gray-100">
                            <td className="px-4 py-3 text-gray-500">{i + 1}</td>
                            <td className="px-4 py-3 text-gray-500">
                              {anggotaNims[i] || "-"}
                            </td>
                            <td className="px-4 py-3 font-medium text-gray-800">
                              {anggotaNames[i] || "-"}
                            </td>
                            <td className="px-4 py-3 text-right text-gray-500">
                              Anggota Mahasiswa
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "dokumen" && (
            <div className="space-y-4">
              <p className="text-xs text-gray-500">
                Dokumen yang diunggah saat pengajuan proposal.
              </p>
              <div className="space-y-3">
                {proposal.proposal_file_path && (
                  <DocumentCard
                    key="proposal"
                    ext="pdf"
                    title={
                      proposal.file_info?.proposal_file?.current_name ||
                      "Proposal Lengkap"
                    }
                    size="-"
                    href={proposal.proposal_file_path}
                  />
                )}
                {proposal.rab_file_path && (
                  <DocumentCard
                    key="rab"
                    ext="xlsx"
                    title={
                      proposal.file_info?.rab_file?.current_name ||
                      "Rencana Anggaran Biaya (RAB)"
                    }
                    size="-"
                    href={proposal.rab_file_path}
                  />
                )}
                {!proposal.proposal_file_path && !proposal.rab_file_path && (
                  <p className="text-xs text-gray-400">
                    Tidak ada dokumen yang diunggah.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === "review" && (
            <div>
              {latestReview ? (
                (() => {
                  const parsed = parseReviewNotes(latestReview.notes);
                  const decisionLabel =
                    parsed.decisionOpt ||
                    (latestReview.status === "ACCEPTED" ||
                    latestReview.status === "REVIEW_DONE"
                      ? "APPROVED"
                      : latestReview.status) ||
                    "-";
                  const rekomStyle = getRekomCardStyle(decisionLabel);
                  const generalNotesText =
                    parsed.generalNotes?.trim() || "-";
                  const hasIndicator = INDICATOR_ROWS.some(
                    (r) => parsed.comments[r.key]?.trim(),
                  );

                  return (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-gray-500">
                          <span className="font-medium text-gray-400">Reviewer:</span>{" "}
                          <span className="font-semibold text-gray-700">
                            {latestReview.reviewer?.name || "Tim Reviewer"}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/dosen-dashboard/proposals/${proposal.id}/review-detail`,
                            )
                          }
                          className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700 transition-colors"
                        >
                          Lihat Detail Catatan <ChevronRight size={14} />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {/* ── Left column ── */}
                        <div className="space-y-4">
                          {/* Rekomendasi Akhir */}
                          <div
                            className={`rounded-xl border p-4 shadow-sm ${rekomStyle}`}
                          >
                            <p className="text-xs font-bold uppercase tracking-wide opacity-80">
                              Rekomendasi Akhir
                            </p>
                            <p className="mt-2 text-sm font-extrabold tracking-tight">
                              {decisionLabel}
                            </p>
                            {latestReview.rekomendasi_akhir && (
                              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed opacity-80">
                                {latestReview.rekomendasi_akhir}
                              </p>
                            )}
                          </div>

                          {/* Catatan Perbaikan / Kelemahan */}
                          <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                            <div className="flex items-center gap-2">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-50">
                                <AlertTriangle
                                  size={14}
                                  className="text-amber-600"
                                />
                              </span>
                              <p className="text-xs font-bold uppercase tracking-wide text-gray-700">
                                Catatan Perbaikan / Kelemahan
                              </p>
                            </div>
                            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-600">
                              {latestReview.kelemahan_proposal?.trim() || "-"}
                            </p>
                          </div>
                        </div>

                        {/* ── Right column ── */}
                        <div className="space-y-4">
                          {/* Catatan Indikator */}
                          <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                            <div className="flex items-center gap-2">
                              <ListChecks
                                size={16}
                                className="text-gray-400"
                              />
                              <p className="text-xs font-bold uppercase tracking-wide text-gray-700">
                                Catatan Indikator
                              </p>
                            </div>
                            <div className="mt-3 divide-y divide-gray-100 rounded-lg border border-gray-100">
                              {INDICATOR_ROWS.map((row) => {
                                const val =
                                  parsed.comments[row.key]?.trim() || "-";
                                const isEmpty = val === "-";
                                return (
                                  <div
                                    key={row.key}
                                    className="flex items-center justify-between gap-3 px-3 py-2.5"
                                  >
                                    <span className="flex items-center gap-2 text-xs text-gray-500">
                                      <span
                                        className={`flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
                                          isEmpty
                                            ? "border-gray-200 bg-white"
                                            : "border-green-200 bg-green-50"
                                        }`}
                                      >
                                        {!isEmpty && (
                                          <CheckCircle2
                                            size={10}
                                            className="text-green-600"
                                          />
                                        )}
                                      </span>
                                      {row.label}
                                    </span>
                                    <span
                                      className={`max-w-[52%] truncate text-right text-xs font-medium ${
                                        isEmpty
                                          ? "text-gray-400"
                                          : "text-gray-700"
                                      }`}
                                      title={val}
                                    >
                                      {val}
                                    </span>
                                  </div>
                                );
                              })}
                              {!hasIndicator && (
                                <p className="px-3 py-2 text-xs text-gray-400">
                                  Tidak ada catatan indikator.
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Catatan Tambahan Reviewer */}
                          <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                            <div className="flex items-center gap-2">
                              <MessageSquare
                                size={16}
                                className="text-gray-400"
                              />
                              <p className="text-xs font-bold uppercase tracking-wide text-gray-700">
                                Catatan Tambahan Reviewer
                              </p>
                            </div>
                            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-600">
                              {generalNotesText}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <p className="text-sm text-gray-500">
                  Belum ada proses review untuk proposal ini.
                </p>
              )}
            </div>
          )}

          {activeTab === "riwayat" && (
            <div className="space-y-6">
              <p className="text-xs text-gray-500">
                Riwayat perubahan status proposal secara kronologis.
              </p>

              {/* Vertical timeline */}
              <div className="relative space-y-6">
                <div className="absolute left-2.5 top-0 bottom-0 w-0.5 bg-gray-200" />

                {timelineItems.map((item, idx) => (
                  <div key={idx} className="relative pl-10">
                    {/* Timeline dot */}
                    <div className="absolute left-0 top-2">
                      <div
                        className={`w-3 h-3 rounded-full border-2 ${
                          item.dotClass
                        }`}
                      />
                    </div>

                    {/* Timeline content */}
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-gray-800">
                        {item.date}
                      </p>
                      <p className="text-sm font-semibold text-gray-800">
                        {item.title}
                      </p>
                      <p className="text-xs text-gray-500">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
        >
          <ChevronLeft size={16} />
          Kembali ke Proposal Saya
        </button>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            <DollarSign size={16} />
            Lihat Keuangan
          </button>

          {isDosen && canEditRevise && (
            <>
              <button
                type="button"
                onClick={handleEditProposal}
                disabled={isSubmittingProposal}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Edit Proposal
              </button>

              <button
                type="button"
                onClick={() => void handleSubmitProposal()}
                disabled={isSubmittingProposal}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-red-300"
              >
                {isSubmittingProposal && (
                  <Loader2 size={14} className="animate-spin" />
                )}
                {isSubmittingProposal ? "Memproses..." : "Submit Ulang Proposal"}
              </button>
            </>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() =>
                navigate(
                  currentRole === "STAFF_LPPM"
                    ? "/staff-lppm/plotting-reviewer"
                    : "/plotting-reviewer",
                )
              }
              disabled={!isPlottableStatus && !(statusKey === "REVIEW_DONE" && proposal.admin_side !== "LOLOS")}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
                !isPlottableStatus && !(statusKey === "REVIEW_DONE" && proposal.admin_side !== "LOLOS")
                  ? "cursor-not-allowed bg-red-200 text-white"
                  : "bg-red-600 text-white hover:bg-red-700"
              }`}
            >
              Plotting Reviewer
            </button>
          )}
        </div>
      </div>

      {isDosen && canEditRevise && isRevision && (
        <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-700">
          Proposal Anda telah ditandai untuk revisi. Silakan baca catatan dari
          reviewer dan lakukan perbaikan, kemudian submit kembali.
        </p>
      )}

      {isAdmin &&
        !isPlottableStatus &&
        !(statusKey === "REVIEW_DONE" && proposal.admin_side !== "LOLOS") && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
            Plotting tidak tersedia untuk status proposal saat ini.
          </p>
        )}
    </div>
  );
}
