import axios from "axios";

export const getKkmErrorMessage = (err: unknown, fallback: string): string => {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { message?: string; errors?: Record<string, string[] | string> }
      | undefined;
    if (data?.errors) {
      const first = Object.values(data.errors)[0];
      if (Array.isArray(first) && first[0]) return first[0];
      if (typeof first === "string" && first) return first;
    }
    if (err.response?.status === 403) return "Akses ditolak. Hanya ADMIN LPPM.";
    return data?.message || err.message || fallback;
  }
  if (err instanceof Error) return err.message;
  return fallback;
};

export const getFilledBarColor = (percent: number): string => {
  if (percent >= 80) return "bg-green-500";
  if (percent >= 50) return "bg-yellow-500";
  return "bg-red-500";
};

export const getFilledBarTrack = (percent: number): string => {
  if (percent >= 80) return "bg-green-100";
  if (percent >= 50) return "bg-yellow-100";
  return "bg-red-100";
};
