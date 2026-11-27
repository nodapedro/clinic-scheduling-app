/** Match the desktop column breakpoints in the two appointment grids. */
export function appointmentColumns(width: number, kind: 'customer' | 'admin'): number | undefined {
  if (width < 1024) return undefined;
  return kind === 'customer' ? (width >= 1200 ? 3 : 2)
    : width >= 1600 ? 4 : width >= 1440 ? 3 : width >= 1280 ? 2 : 1;
}

/** Desktop has three rows by default; mixed-page history is sized by the API. */
export function appointmentPageSize(width: number, _height: number, kind: 'customer' | 'admin'): number {
  const columns = appointmentColumns(width, kind);
  return columns === undefined ? 10 : columns * 3;
}
