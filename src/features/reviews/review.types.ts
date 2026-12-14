// ─── Review paralel: dua sisi keputusan independen ───────────────────────────
// Diimpor dari proposal.types agar satu sumber definisi.
import type { AdminSide, ReviewSide } from "../proposals/proposal.types";

export type { AdminSide, ReviewSide };

// ─── Proposal Status ─────────────────────────────────────────────────────────
export type ProposalStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "ADMIN_REVISION"
  | "ADMIN_VERIFIED"
  | "UNDER_REVIEW"
  | "REVISION"
  | "REVIEW_DONE"
  | "ACCEPTED"
  | "REJECTED";

// ─── Status hasil review dari reviewer ───────────────────────────────────────
// REVIEW_DONE = rekomendasi "Layak Didanai" (menunggu keputusan akhir Admin
// LPPM); REJECTED = keputusan final "Tidak Layak Didanai"; REVISION = revisi.
export type ReviewDecision = "REVIEW_DONE" | "REJECTED" | "REVISION";

// ─── Assigned Proposal (GET /proposals/assigned) ─────────────────────────────
// Buta identitas: untuk reviewer internal (REVIEWER/REVIEWER_EKSTERNAL) BE
// memask field identitas menjadi null — user, faculty, lead_researcher_id
// bisa kosong. Sisi admin_side/review_side = track keputusan paralel.
export interface AssignedProposal {
  id: number;
  title: string;
  lead_researcher_id: number | null;
  // Opsi B: ketua eksplisit per Peran, nullable untuk proposal lama
  nama_ketua?: string | null;
  nidn_ketua?: string | null;
  user: {
    name: string | null;
    nidn_nip: string | null;
  } | null;
  faculty: string | null;
  skema: string;
  funding_request_amount: number;
  status: ProposalStatus;
  admin_side?: AdminSide;
  review_side?: ReviewSide;
  abstrak?: string | null;
  proposal_file_path: string | null;
  rab_file_path: string | null;
  submitted_at: string;
  assigned_at: string;
  created_at: string;
  updated_at: string;
}

export interface AssignedProposalMeta {
  totalData: number;
  totalPages: number;
  currentPage: number;
  limit: number;
}

export interface AssignedProposalsResponse {
  message: string;
  data: AssignedProposal[];
  meta: AssignedProposalMeta;
}

// ─── Evaluate Proposal (PUT /proposals/{id}/evaluate) ────────────────────────
export interface EvaluatePayloadDraft {
  is_draft: true;
  status?: ReviewDecision;
  score_perumusan?: number;
  score_tinjauan?: number;
  score_metode?: number;
  score_anggaran?: number;
  score_luaran?: number;
  kekuatan_proposal?: string;
  kelemahan_proposal?: string;
  rekomendasi_akhir?: string;
  notes?: string;
}

export interface EvaluatePayloadFinal {
  is_draft: false;
  decision: "APPROVED" | "REJECTED" | "REVISION_MINOR" | "REVISION_MAJOR";
  status: ReviewDecision;
  score_perumusan: number;
  score_tinjauan: number;
  score_metode: number;
  score_anggaran: number;
  score_luaran: number;
  kekuatan_proposal: string;
  kelemahan_proposal: string;
  rekomendasi_akhir: string;
  notes?: string;
}

export type EvaluatePayload = EvaluatePayloadDraft | EvaluatePayloadFinal;

export interface ReviewRecord {
  id: number;
  proposal_id: number;
  reviewer_id: number;
  status: ProposalStatus;
  notes: string | null;
  score_perumusan: number | null;
  score_tinjauan: number | null;
  score_metode: number | null;
  score_anggaran: number | null;
  score_luaran: number | null;
  total_score: number | null;
  kekuatan_proposal: string | null;
  kelemahan_proposal: string | null;
  rekomendasi_akhir: string | null;
  created_at: string;
}

export interface EvaluateDraftResponse {
  message: string;
  data: ReviewRecord;
}

export interface EvaluateSubmitResponse {
  message: string;
  data: {
    review: ReviewRecord;
    proposal: AssignedProposal;
  };
}

export type EvaluateResponse = EvaluateDraftResponse | EvaluateSubmitResponse;

// ─── Review History (GET /proposals/{id}/reviews) ────────────────────────────
export interface ReviewHistoryItem extends ReviewRecord {
  reviewer: {
    id: number;
    name: string;
    email: string;
  };
}

export interface ReviewHistoryResponse {
  message: string;
  data: ReviewHistoryItem[];
}

// ─── Legacy types (kept for backward compat) ─────────────────────────────────
export interface ReviewProposal {
  id: number;
  title: string;
  category: string;
  status: string;
  reviewer: string;
}

export interface ReviewerOption {
  id: number;
  name: string;
  email: string;
  role: "REVIEWER" | "REVIEWER_EKSTERNAL";
}

export interface AssignReviewersResponse {
  message: string;
  data: AssignedProposal;
}

// ─── Plotting manual: GET /proposals/{id}/reviewer-candidates ────────────────
export interface ReviewerCandidate {
  id: number;
  name: string;
  /** Fakultas reviewer (null bila tidak terdaftar). */
  faculty: string | null;
  /** Fakultas reviewer sama dengan fakultas proposal. */
  is_sebidang: boolean;
  /** Jumlah proposal yang sedang/melewati direview reviewer ini. */
  beban: number;
  /** false = konflik kepentingan; tampil tetapi tidak bisa dipilih. */
  eligible: boolean;
  /** Alasan ketidakeligiblean (konflik kepentingan). Kosong bila eligible. */
  alasan: string[];
}

export interface ReviewerCandidatesResponse {
  message: string;
  data: {
    proposal: {
      id: number;
      title: string;
      faculty: string | null;
      status: ProposalStatus;
    };
    candidates: ReviewerCandidate[];
  };
}

// ─── Plotting manual: POST /proposals/{id}/reviewer ──────────────────────────
export interface AssignManualReviewerPayload {
  reviewerId: number;
}

export interface AssignManualReviewerResponse {
  message: string;
  data: {
    proposalId: number;
    status: ProposalStatus;
    reviewer: {
      id: number;
      name: string;
      faculty: string | null;
      is_sebidang: boolean;
    };
  };
}

// ─── Reassign reviewer: PUT /proposals/{id}/reviewer ─────────────────────────
export interface ReassignReviewerResponse {
  message: string;
  data: {
    proposalId: number;
    status: ProposalStatus;
    reviewer: {
      id: number;
      name: string;
      faculty: string | null;
      is_sebidang: boolean;
    };
  };
}

// ─── Plotting terpadu: POST /proposals/{id}/plotting ──────────────────────────
export interface PlottingPayload {
  reviewerId?: number;
  /** number = tugaskan; null = bersihkan; undefined = tidak disentuh. */
  adminVerifierId?: number | null;
}

export interface PlottingResponse {
  message: string;
  data: {
    proposalId: number;
    status: ProposalStatus;
    reviewer?: {
      id: number;
      name: string;
      faculty: string | null;
      is_sebidang: boolean;
    };
    adminVerifier?: { id: number; name: string } | null;
  };
}

// ─── Set verifikator: PUT /proposals/{id}/admin-verifier ──────────────────────
export interface SetAdminVerifierPayload {
  /** number = tugaskan/ganti; null = bersihkan (kembali klaim bebas). */
  verifierId: number | null;
}

export interface SetAdminVerifierResponse {
  message: string;
  data: {
    proposalId: number;
    status: ProposalStatus;
    adminVerifier: { id: number; name: string } | null;
  };
}
