import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import Pagination from "@/components/common/Pagination";
import {
  getAdminVerificationQueue,
  type AdminQueueItem,
} from "./adminVerification.api";

const statusLabel: Record<string, string> = {
  SUBMITTED: "Menunggu Verifikasi",
  ADMIN_REVISION: "Revisi Administrasi",
  REVISION: "Revisi Reviewer",
  REVIEW_DONE: "Menunggu Keputusan",
};

const statusClass: Record<string, string> = {
  SUBMITTED: "bg-orange-100 text-orange-700",
  ADMIN_REVISION: "bg-red-100 text-red-700",
  REVISION: "bg-amber-100 text-amber-700",
  REVIEW_DONE: "bg-indigo-100 text-indigo-700",
};

const formatDate = (value?: string | null) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getErrorMessage = (err: unknown, fallback: string) =>
  axios.isAxiosError(err)
    ? err.response?.data?.message || err.message || fallback
    : err instanceof Error
      ? err.message
      : fallback;

export default function AdminVerificationList() {
  const navigate = useNavigate();

  const [queueState, setQueueState] = useState<{
    queryKey: string;
    rows: AdminQueueItem[];
    totalPages: number;
    totalItems: number;
    error: string | null;
  }>({
    queryKey: "",
    rows: [],
    totalPages: 1,
    totalItems: 0,
    error: null,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const requestIdRef = useRef(0);

  const queryKey = `${page}|${debouncedSearch}`;
  const isLoading = queueState.queryKey !== queryKey;
  const rows = queueState.rows;
  const totalPages = queueState.totalPages;
  const totalItems = queueState.totalItems;
  const error = queueState.error;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const requestId = ++requestIdRef.current;

    getAdminVerificationQueue({
      page,
      search: debouncedSearch,
    })
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setQueueState({
          queryKey: `${page}|${debouncedSearch}`,
          rows: res.data,
          totalPages: res.meta.totalPages,
          totalItems: res.meta.totalData,
          error: null,
        });
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return;
        setQueueState({
          queryKey: `${page}|${debouncedSearch}`,
          rows: [],
          totalPages: 1,
          totalItems: 0,
          error: getErrorMessage(err, "Gagal memuat antrean verifikasi."),
        });
      });
  }, [page, debouncedSearch]);

  const openDetail = (row: AdminQueueItem) => {
    navigate(`/reviewer-administrasi-dashboard/antrean/${row.id}`);
  };

  return (
    <div className="p-8">
      <div className="mb-6 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Antrean Verifikasi Administrasi
          </h1>
          <p className="text-sm text-gray-500">
            Daftar proposal yang ditugaskan kepada Anda untuk pemeriksaan
            kelengkapan berkas.
          </p>
        </div>
        <p className="text-sm text-gray-500">
          <span className="font-semibold text-gray-800">{totalItems}</span>{" "}
          pengajuan di antrean
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <div className="flex w-72 items-center rounded-lg border px-3">
            <Search size={16} className="text-gray-400" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full p-2 text-sm outline-none"
              placeholder="Cari judul atau nama peneliti..."
            />
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-gray-500">
            <tr>
              <th className="py-3">Tgl Masuk</th>
              <th>Judul Proposal</th>
              <th>Peneliti</th>
              <th>Skema</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>

          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-gray-500">
                  Memuat antrean...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-gray-500">
                  Tidak ada pengajuan pada antrean ini.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-b last:border-0">
                  <td className="py-4">
                    {formatDate(row.submitted_at || row.created_at)}
                  </td>
                  <td className="max-w-xs">
                    <p className="font-medium text-gray-800">{row.title}</p>
                    {row.latest_admin_verification?.catatan && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-red-600">
                        Catatan terakhir:{" "}
                        {row.latest_admin_verification.catatan}
                      </p>
                    )}
                  </td>
                  <td>{row.user?.name ?? `ID ${row.lead_researcher_id}`}</td>
                  <td>{row.skema}</td>
                  <td>
                    <span
                      className={`rounded px-2 py-1 text-xs font-medium ${
                        statusClass[row.status] ?? "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {statusLabel[row.status] ?? row.status}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => openDetail(row)}
                      className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                    >
                      Periksa
                    </button>
                  </td>
                </tr>
              ))
            )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="mt-4 flex justify-center border-t border-gray-200 pt-4">
            <Pagination
              page={page}
              totalPages={totalPages}
              onPageChange={setPage}
              isLoading={isLoading}
            />
          </div>
        )}
      </div>
    </div>
  );
}
