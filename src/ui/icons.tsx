const I = (d: string) => () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);
export const Back = I('M15 5l-7 7 7 7');
export const Gear = I('M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4');
export const Refresh = I('M20 11a8 8 0 1 0-2 6M20 5v6h-6');
export const Search = I('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4');
export const FolderIcon = I('M3 6h6l2 3h10v10H3z');
export const Full = I('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5');
export const Double = I('M12 5v14M3 5h18v14H3z');
export const Single = I('M7 4h10v16H7z');
export const Check = I('M5 12l5 5 9-10');
