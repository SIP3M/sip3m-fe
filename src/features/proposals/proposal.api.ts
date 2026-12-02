import { api } from "@/services/api";
import {
  DeleteProposalResponse,
  GetAllProposalsResponse,
  GetProposalByIdResponse,
  ProposalStatus,
  SubmitProposalResponse,
  UpsertProposalPayload,
  UpdateProposalStatusPayload,
  UpdateProposalStatusResponse,
} from "./proposal.types";

interface GetAllProposalsParams {
  page?: number;
  search?: string;
  skema?: string;
  tahun?: number | string;
  status?: ProposalStatus;
}

const PROPOSALS_ENDPOINT = "/proposals";

export const getAllProposals = async (
  params?: GetAllProposalsParams,
): Promise<GetAllProposalsResponse> => {
  const res = await api.get<GetAllProposalsResponse>(PROPOSALS_ENDPOINT, {
    params: {
      page: params?.page ?? 1,
      search: params?.search?.trim() || undefined,
      skema: params?.skema?.trim() || undefined,
      tahun: params?.tahun ? Number(params.tahun) : undefined,
      status: params?.status?.trim() || undefined,
    },
  });

  return res.data;
};

export const exportProposalsExcel = async (): Promise<Blob> => {
  const res = await api.get("/proposals/export/excel", {
    responseType: "blob",
  });
  return res.data;
};

export const getMyProposals = async (
  params?: GetAllProposalsParams,
): Promise<GetAllProposalsResponse> => {
  const res = await api.get<GetAllProposalsResponse>("/proposals/me", {
    params: {
      page: params?.page ?? 1,
      search: params?.search?.trim() || undefined,
      status: params?.status?.trim() || undefined,
    },
  });

  return res.data;
};

export const getProposalById = async (
  id: number,
): Promise<GetProposalByIdResponse> => {
  const res = await api.get<GetProposalByIdResponse>(`/proposals/${id}`);
  return res.data;
};

export const updateProposalStatus = async (
  id: number,
  payload: UpdateProposalStatusPayload,
): Promise<UpdateProposalStatusResponse> => {
  const res = await api.patch<UpdateProposalStatusResponse>(
    `/proposals/${id}/status`,
    payload,
  );
  return res.data;
};

export const assignProposalReviewersAuto = async (
  id: number,
): Promise<GetProposalByIdResponse> => {
  const res = await api.post<GetProposalByIdResponse>(
    `/proposals/${id}/assign-reviewers`,
    {},
  );
  return res.data;
};

export interface BulkAssignReviewersResponse {
  message: string;
  data: {
    success: Array<{
      proposalId: number;
      title: string;
      reviewerId: number;
      reviewerName: string;
      adminVerifierId?: number;
      adminVerifierName?: string;
    }>;
    failed: Array<{
      proposalId: number;
      reason: string;
    }>;
  };
}

export const editProposalApi = async (id: number, formData: FormData) => {
  const response = await api.put(`/proposals/${id}`, formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return response.data;
};

/**
 * Plotting massal.
 * @param reviewerId Opsional — bila diisi, semua proposal yang valid
 * ditugaskan ke 1 reviewer pilihan admin (mode manual); tanpa field ini →
 * sistem memilih reviewer otomatis per proposal. Proposal bermasalah
 * (sudah terplot/konflik) dilewati dan masuk `failed`.
 * @param adminVerifierId Opsional — verifikator administrasi SERAGAM untuk
 * semua proposal yang berhasil. Kombinasi beda-beda per proposal pakai
 * POST /proposals/{id}/plotting.
 */
export const bulkAssignProposalReviewers = async (
  proposalIds: number[],
  reviewerId?: number,
  adminVerifierId?: number,
): Promise<BulkAssignReviewersResponse> => {
  const body: Record<string, unknown> = { proposalIds };
  if (reviewerId !== undefined) body.reviewerId = reviewerId;
  if (adminVerifierId !== undefined) body.adminVerifierId = adminVerifierId;

  const res = await api.post<BulkAssignReviewersResponse>(
    "/proposals/bulk-assign-reviewers",
    body,
  );
  return res.data;
};

const buildProposalFormData = (payload: UpsertProposalPayload) => {
  const formData = new FormData();

  if (payload.title !== undefined) {
    formData.append("title", payload.title);
  }

  if (payload.faculty !== undefined) {
    formData.append("faculty", payload.faculty);
  }

  if (payload.skema !== undefined) {
    formData.append("skema", payload.skema);
  }

  if (payload.sumber_data_penelitian !== undefined) {
    formData.append("sumber_data_penelitian", payload.sumber_data_penelitian);
  }

  if (payload.sumber_pendanaan !== undefined) {
    formData.append("sumber_pendanaan", payload.sumber_pendanaan);
  }

  if (payload.nama_ketua !== undefined) {
    formData.append("nama_ketua", payload.nama_ketua);
  }

  if (payload.nidn_ketua !== undefined) {
    formData.append("nidn_ketua", payload.nidn_ketua);
  }

  if (payload.instansi !== undefined) {
    formData.append("instansi", payload.instansi);
  }

  if (payload.dosen_terlibat !== undefined) {
    formData.append("dosen_terlibat", payload.dosen_terlibat);
  }

  if (payload.nidn_dosen_terlibat !== undefined) {
    formData.append("nidn_dosen_terlibat", payload.nidn_dosen_terlibat);
  }

  if (payload.nama_anggota !== undefined) {
    formData.append("nama_anggota", payload.nama_anggota);
  }

  if (payload.nim_anggota !== undefined) {
    formData.append("nim_anggota", payload.nim_anggota);
  }

  if (payload.funding_request_amount !== undefined) {
    formData.append(
      "funding_request_amount",
      String(payload.funding_request_amount),
    );
  }

  if (payload.is_draft !== undefined) {
    formData.append("is_draft", String(payload.is_draft));
  }

  if (payload.proposal_file) {
    formData.append("proposal_file", payload.proposal_file);
  }

  if (payload.rab_file) {
    formData.append("rab_file", payload.rab_file);
  }

  if (payload.detail_sumber_penelitian !== undefined) {
    formData.append("detail_sumber_penelitian", payload.detail_sumber_penelitian);
  }

  if (payload.tujuan_penelitian !== undefined) {
    formData.append("tujuan_penelitian", payload.tujuan_penelitian);
  }

  if (payload.metode_penelitian !== undefined) {
    formData.append("metode_penelitian", payload.metode_penelitian);
  }

  if (payload.abstrak !== undefined) {
    formData.append("abstrak", payload.abstrak);
  }

  return formData;
};

export const createProposal = async (
  payload: UpsertProposalPayload,
): Promise<GetProposalByIdResponse> => {
  const res = await api.post<GetProposalByIdResponse>(
    "/proposals",
    buildProposalFormData(payload),
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    },
  );

  return res.data;
};

export const updateProposal = async (
  id: number,
  payload: UpsertProposalPayload,
): Promise<GetProposalByIdResponse> => {
  const res = await api.put<GetProposalByIdResponse>(
    `/proposals/${id}`,
    buildProposalFormData(payload),
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    },
  );

  return res.data;
};

export const deleteProposal = async (
  id: number,
): Promise<DeleteProposalResponse> => {
  const res = await api.delete<DeleteProposalResponse>(`/proposals/${id}`);
  return res.data;
};

export const submitProposal = async (
  id: number,
): Promise<SubmitProposalResponse> => {
  const res = await api.patch<SubmitProposalResponse>(
    `/proposals/${id}/submit`,
  );
  return res.data;
};

// Search Dosen
export interface Dosen {
  id: number;
  name: string;
  nidn: string;
  email: string;
  fakultas: {
    id: number;
    nama: string;
  };
}

export interface SearchDosenResponse {
  message: string;
  data: Dosen[];
}

export const searchDosen = async (query: string): Promise<SearchDosenResponse> => {
  if (!query.trim()) {
    throw new Error("Query parameter 'q' tidak boleh kosong.");
  }
  
  const res = await api.get<SearchDosenResponse>("/dosen/search", {
    params: { q: query.trim() },
  });
  return res.data;
};

// Search Mahasiswa
export interface Mahasiswa {
  id: number;
  name: string;
  nim: string;
  email: string;
  program_studi: {
    id: number;
    nama: string;
  };
}

export interface SearchMahasiswaResponse {
  message: string;
  data: Mahasiswa[];
}

export const searchMahasiswa = async (query: string): Promise<SearchMahasiswaResponse> => {
  if (!query.trim()) {
    throw new Error("Query parameter 'q' tidak boleh kosong.");
  }
  
  const res = await api.get<SearchMahasiswaResponse>("/mahasiswa/search", {
    params: { q: query.trim() },
  });
  return res.data;
};

// Get list fakultas
export interface Fakultas {
  id: number;
  nama: string;
}

export interface GetFakultasResponse {
  data: Fakultas[];
}

export const getFakultasList = async (): Promise<GetFakultasResponse> => {
  const res = await api.get<GetFakultasResponse>("/fakultas");
  return res.data;
};
