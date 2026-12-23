import type { BulkLookupResultItem, NormalizedIpData } from "@/types/ip";

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function downloadJson(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  triggerDownload(blob, filename);
}

export function downloadIpJson(data: NormalizedIpData): void {
  const safeIp = data.ip.replace(/[^a-zA-Z0-9._-]/g, "_");
  downloadJson(data, `geotrace-${safeIp}.json`);
}

export function downloadBulkCsv(items: BulkLookupResultItem[]): void {
  const headers = [
    "Query",
    "Status",
    "IP",
    "Version",
    "Country",
    "Country Code",
    "Region",
    "City",
    "Postal",
    "Latitude",
    "Longitude",
    "Timezone",
    "ISP",
    "Organization",
    "ASN",
    "Proxy",
    "Hosting",
    "Mobile",
    "Provider",
    "Cached",
    "Error",
  ];

  const rows = items.map((item) => {
    const d = item.data;
    return [
      item.query,
      item.success ? "OK" : "ERROR",
      d?.ip ?? "",
      d?.version ?? "",
      d?.country ?? "",
      d?.country_code ?? "",
      d?.region ?? "",
      d?.city ?? "",
      d?.postal ?? "",
      d?.latitude ?? "",
      d?.longitude ?? "",
      d?.timezone ?? "",
      d?.isp ?? "",
      d?.org ?? "",
      d?.asn ?? "",
      d?.is_proxy ?? "",
      d?.is_hosting ?? "",
      d?.is_mobile ?? "",
      d?.provider ?? "",
      d?.cached ?? "",
      item.error ?? "",
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  const csvContent = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const timestamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  triggerDownload(blob, `geotrace-bulk-${timestamp}.csv`);
}
