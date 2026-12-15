const fmt = new Intl.DateTimeFormat("es-EC", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
export const formatDateEs = (ymd: string) => fmt.format(new Date(`${ymd}T12:00:00Z`));
