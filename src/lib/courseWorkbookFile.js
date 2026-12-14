import { supaBearer } from "@/api/exmAuth";

export const courseWorkbookReaderPath = (accessId) => `/konto/czytaj/${encodeURIComponent(accessId)}/zeszyt`;

export async function courseWorkbookResponse(accessId, signal) {
  const token = await supaBearer();
  if (!token) return new Response(null, { status: 401 });
  return fetch("/functions/courseKit", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/pdf" },
    body: JSON.stringify({ action: "material_pdf", access_id: accessId }),
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    signal,
  });
}

export async function downloadCourseWorkbook(accessId) {
  const response = await courseWorkbookResponse(accessId);
  if (!response.ok || response.headers.get("content-type")?.split(";")[0] !== "application/pdf") {
    throw new Error([401, 403].includes(response.status)
      ? "Pobranie wymaga zakupu M01 i aktywnego dostępu."
      : "Nie udało się pobrać zeszytu. Spróbuj ponownie.");
  }
  const name = response.headers.get("content-disposition")?.match(/filename="([A-Za-z0-9._-]+[.]pdf)"/i)?.[1];
  const url = URL.createObjectURL(await response.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name || "EXMORTIS_M01_Zeszyt_uczestnika.pdf";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
