"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { Modal } from "@mis/ui/modal";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";

type DocumentInfo = { fileName: string; pageCount: number };
type Props = {
  open: boolean;
  documentPath: string;
  courseName: string;
  fileName: string;
  studentLabel: string;
  getAccessToken: () => Promise<string>;
  onClose: () => void;
};
type FlipDirection = "next" | "previous" | null;

export function SecurePdfFlipbook({ open, documentPath, courseName, fileName, studentLabel, getAccessToken, onClose }: Props) {
  const [documentInfo, setDocumentInfo] = useState<DocumentInfo | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [firstPage, setFirstPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [wide, setWide] = useState(false);
  const [bookSize, setBookSize] = useState({ width: 0, height: 0 });
  const [pageImages, setPageImages] = useState<Record<number, string>>({});
  const [protectedView, setProtectedView] = useState(false);
  const [flipDirection, setFlipDirection] = useState<FlipDirection>(null);
  const [flipProgress, setFlipProgress] = useState(false);
  const [jumpValue, setJumpValue] = useState("1");
  const bookRef = useRef<HTMLDivElement>(null);
  const urlsRef = useRef(new Map<number, string>());
  const requestControllersRef = useRef(new Set<AbortController>());
  const flipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadGenerationRef = useRef(0);

  const basePath = documentPath;
  const lastPage = documentInfo?.pageCount ?? 0;
  const visiblePages = wide
    ? firstPage === 1 ? [null, 1] : [firstPage, firstPage + 1 <= lastPage ? firstPage + 1 : null]
    : [firstPage];
  const visibleLastPage = Math.max(...visiblePages.filter((page): page is number => page !== null), 1);
  const nextFirstPage = wide ? (firstPage === 1 ? 2 : firstPage + 2) : firstPage + 1;
  const previousFirstPage = wide ? (firstPage <= 2 ? 1 : firstPage - 2) : firstPage - 1;

  const clearPageImages = useCallback(() => {
    for (const controller of requestControllersRef.current) controller.abort();
    requestControllersRef.current.clear();
    for (const url of urlsRef.current.values()) URL.revokeObjectURL(url);
    urlsRef.current.clear();
    setPageImages({});
  }, []);

  const fetchPageImage = useCallback(async (pageNumber: number, signal?: AbortSignal) => {
    const token = await getAccessToken();
    const response = await fetch(`${API_BASE}${basePath}/pages/${pageNumber}`, {
      headers: { Authorization: `Bearer ${token}`, "x-active-role": "student" },
      cache: "no-store",
      signal,
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { error?: { message?: string }; message?: string } | null;
      throw new Error(body?.error?.message ?? body?.message ?? `Unable to load PDF page ${pageNumber}`);
    }
    return URL.createObjectURL(await response.blob());
  }, [basePath, getAccessToken]);

  const ensurePageImage = useCallback(async (pageNumber: number) => {
    if (pageNumber < 1 || pageNumber > lastPage || urlsRef.current.has(pageNumber)) return;
    const controller = new AbortController();
    requestControllersRef.current.add(controller);
    try {
      const objectUrl = await fetchPageImage(pageNumber, controller.signal);
      if (controller.signal.aborted || !open || protectedView) {
        URL.revokeObjectURL(objectUrl);
        return;
      }
      urlsRef.current.set(pageNumber, objectUrl);
      setPageImages((current) => ({ ...current, [pageNumber]: objectUrl }));
    } finally {
      requestControllersRef.current.delete(controller);
    }
  }, [fetchPageImage, lastPage, open, protectedView]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setError("");
    setDocumentInfo(null);
    setFirstPage(1);
    setJumpValue("1");
    setProtectedView(false);
    void (async () => {
      try {
        const token = await getAccessToken();
        const response = await fetch(`${API_BASE}${basePath}`, {
          headers: { Authorization: `Bearer ${token}`, "x-active-role": "student" },
          cache: "no-store",
          signal: controller.signal,
        });
        const body = await response.json().catch(() => null) as { item?: DocumentInfo; error?: { message?: string }; message?: string } | null;
        if (!response.ok || !body?.item) throw new Error(body?.error?.message ?? body?.message ?? "Unable to open this PDF");
        if (active) {
          setDocumentInfo(body.item);
          setJumpValue("1");
        }
      } catch (cause) {
        if (active && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to open this PDF");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; controller.abort(); };
  }, [basePath, getAccessToken, open]);

  useEffect(() => {
    if (!open) clearPageImages();
  }, [clearPageImages, open]);

  useEffect(() => {
    if (!open) return;
    const media = window.matchMedia("(min-width: 900px)");
    const update = () => setWide(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [open]);

  useEffect(() => {
    const stage = bookRef.current;
    if (!open || !stage) return;
    const resize = () => {
      const pageRatio = wide ? 1.414 : 0.707;
      const availableWidth = Math.max(0, stage.clientWidth - 112);
      const availableHeight = Math.max(0, stage.clientHeight - 48);
      const width = Math.min(availableWidth, availableHeight * pageRatio, 1200);
      setBookSize({ width, height: width / pageRatio });
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [open, wide]);

  useEffect(() => {
    if (!open || !documentInfo || protectedView) return;
    const generation = ++loadGenerationRef.current;
    const pages = new Set<number>();
    for (const page of visiblePages) if (page !== null) pages.add(page);
    for (const page of [firstPage - (wide ? 2 : 1), visibleLastPage + 1, visibleLastPage + 2]) {
      if (page >= 1 && page <= lastPage) pages.add(page);
    }
    for (const page of pages) void ensurePageImage(page).catch((cause) => {
      if (generation === loadGenerationRef.current && cause instanceof Error && cause.name !== "AbortError") setError(cause.message);
    });
    const keep = new Set<number>();
    for (let page = Math.max(1, firstPage - 2); page <= Math.min(lastPage, visibleLastPage + 2); page += 1) keep.add(page);
    for (const [page, url] of urlsRef.current) {
      if (!keep.has(page)) {
        URL.revokeObjectURL(url);
        urlsRef.current.delete(page);
      }
    }
    setPageImages((current) => Object.fromEntries(Object.entries(current).filter(([page]) => keep.has(Number(page)))));
    return () => { loadGenerationRef.current += 1; };
  }, [documentInfo, ensurePageImage, firstPage, lastPage, open, protectedView, visibleLastPage, wide]);

  useEffect(() => () => {
    clearPageImages();
    if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
  }, [clearPageImages]);

  const lockView = useCallback(() => {
    setProtectedView(true);
    setFlipDirection(null);
    setFlipProgress(false);
    if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
    flipTimerRef.current = null;
    clearPageImages();
  }, [clearPageImages]);

  useEffect(() => {
    if (!open) return;
    const onVisibility = () => { if (document.visibilityState === "hidden") lockView(); };
    const onBeforePrint = () => lockView();
    const onBlur = () => lockView();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "PrintScreen" || (event.ctrlKey && event.key.toLowerCase() === "p") || (event.metaKey && event.key.toLowerCase() === "p")) {
        if (event.key !== "PrintScreen") event.preventDefault();
        lockView();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("blur", onBlur);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [lockView, open]);

  const turnTo = useCallback(async (targetPage: number, direction: Exclude<FlipDirection, null>) => {
    if (!lastPage || protectedView || flipDirection) return;
    const target = Math.max(1, Math.min(lastPage, targetPage));
    if (target === firstPage) return;
    const currentPages = wide ? firstPage === 1 ? [1] : [firstPage, firstPage + 1].filter((page) => page <= lastPage) : [firstPage];
    const targetPages = wide ? target === 1 ? [1] : [target, target + 1].filter((page) => page <= lastPage) : [target];
    const requiredPages = [...new Set([...currentPages, ...targetPages])];
    try {
      await Promise.all(requiredPages.map(ensurePageImage));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load the next page");
      return;
    }
    if (protectedView) return;
    setFlipDirection(direction);
    setFlipProgress(false);
    requestAnimationFrame(() => setFlipProgress(true));
    if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
    flipTimerRef.current = setTimeout(() => {
      setFirstPage(target);
      setJumpValue(String(target));
      setFlipDirection(null);
      setFlipProgress(false);
      flipTimerRef.current = null;
    }, 620);
  }, [ensurePageImage, firstPage, flipDirection, lastPage, protectedView, wide]);

  const pointerStart = useRef<number | null>(null);
  const pageSource = (page: number | null) => page === null ? null : pageImages[page] ?? null;
  const displayedFrontPage = wide ? (flipDirection === "previous" ? firstPage : firstPage === 1 ? 1 : firstPage + 1) : firstPage;
  const turnedPage = flipDirection === "next" ? (wide ? (firstPage === 1 ? 2 : firstPage + 2) : firstPage + 1) : flipDirection === "previous" ? Math.max(1, wide ? previousFirstPage + 1 : previousFirstPage) : null;
  const turnTargetPage = turnedPage ?? firstPage;
  const underlayPages = flipDirection === "next"
    ? (wide ? (turnTargetPage === 2 ? [null, 3] : [turnTargetPage, turnTargetPage + 1 <= lastPage ? turnTargetPage + 1 : null]) : [turnTargetPage])
    : flipDirection === "previous"
      ? (wide ? (previousFirstPage === 1 ? [null, 1] : [previousFirstPage, previousFirstPage + 1 <= lastPage ? previousFirstPage + 1 : null]) : [previousFirstPage])
      : [];

  return (
    <Modal open={open} onClose={onClose} className="w-full max-w-7xl h-[94vh] max-h-[94vh] p-4 sm:p-5 bg-white rounded-3xl border border-rose-50 shadow-2xl flex flex-col gap-3 font-sans">
      <header className="flex items-center justify-between shrink-0 border-b border-rose-50 pb-3">
        <div className="min-w-0">
          <h2 className="truncate text-xl sm:text-2xl font-medium text-gray-700">{courseName}</h2>
          <p className="truncate text-xs sm:text-sm text-zinc-500">{documentInfo?.fileName ?? fileName}</p>
        </div>
        <IconButton label="Close" icon="cross" size="sm" onClick={onClose} />
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-neutral-100 px-3 py-2 text-sm text-gray-700">
        <div className="flex items-center gap-2">
          <Button variant="gray" size="sm" disabled={!documentInfo || firstPage <= 1 || Boolean(flipDirection) || protectedView} onClick={() => void turnTo(previousFirstPage, "previous")}>Previous</Button>
          <span className="min-w-24 text-center text-xs font-medium">{documentInfo ? `${firstPage}${wide && visiblePages[1] ? `–${visiblePages[1]}` : ""} / ${lastPage}` : "Loading pages…"}</span>
          <Button variant="gray" size="sm" disabled={!documentInfo || nextFirstPage > lastPage || Boolean(flipDirection) || protectedView} onClick={() => void turnTo(nextFirstPage, "next")}>Next</Button>
        </div>
        <form className="flex items-center gap-1" onSubmit={(event) => { event.preventDefault(); void turnTo(Number(jumpValue), Number(jumpValue) >= firstPage ? "next" : "previous"); }}>
          <label htmlFor="courseware-page-jump" className="text-xs text-zinc-500">Page</label>
          <input id="courseware-page-jump" type="number" min={1} max={lastPage || undefined} value={jumpValue} onChange={(event) => setJumpValue(event.target.value)} className="w-16 rounded-md border border-neutral-300 bg-white px-2 py-1 text-sm" disabled={!documentInfo || protectedView} />
          <Button type="submit" variant="gray" size="sm" disabled={!documentInfo || protectedView}>Go</Button>
        </form>
        <div className="flex items-center gap-2">
          <button type="button" className="rounded px-2 py-1 hover:bg-neutral-200" title="Zoom out" onClick={() => setZoom((value) => Math.max(60, value - 10))} disabled={protectedView}>−</button>
          <span className="w-12 text-center text-xs tabular-nums">{zoom}%</span>
          <button type="button" className="rounded px-2 py-1 hover:bg-neutral-200" title="Zoom in" onClick={() => setZoom((value) => Math.min(150, value + 10))} disabled={protectedView}>+</button>
          <button type="button" className="rounded px-2 py-1 hover:bg-neutral-200 text-xs" onClick={() => {
            if (!document.fullscreenElement) void bookRef.current?.closest("[role='dialog']")?.requestFullscreen?.();
            else void document.exitFullscreen?.();
          }}>Fullscreen</button>
        </div>
      </div>

      <div
        ref={bookRef}
        className="secure-pdf-reader-content relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-white p-3 sm:p-6"
        style={{ touchAction: "pan-y" }}
        onPointerDown={(event) => { pointerStart.current = event.clientX; }}
        onPointerUp={(event) => {
          if (pointerStart.current === null) return;
          const delta = event.clientX - pointerStart.current;
          pointerStart.current = null;
          if (Math.abs(delta) > 60) void turnTo(delta < 0 ? nextFirstPage : previousFirstPage, delta < 0 ? "next" : "previous");
        }}
        onPointerCancel={() => { pointerStart.current = null; }}
        onContextMenu={(event) => event.preventDefault()}
      >
        {protectedView ? (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black p-6 text-center text-white">
            <p className="text-base font-medium">Reading is paused for content protection.</p>
            <p className="max-w-lg text-sm text-white/70">The browser reported that this page was hidden, lost focus, or received a print/capture shortcut. This does not identify which action occurred.</p>
            <Button variant="primary" onClick={() => {
              if (!document.hasFocus() || document.visibilityState !== "visible") return;
              setProtectedView(false);
              setError("");
            }}>Resume reading</Button>
          </div>
        ) : (
          <>
            {loading && <div className="absolute inset-0 z-20 grid place-items-center bg-neutral-900 text-sm text-white/80">Preparing secure reader…</div>}
            {error && <div role="alert" className="absolute inset-x-4 top-4 z-20 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
            <div
              className="relative flex max-h-full max-w-full items-center justify-center transition-transform duration-200"
              style={{ width: bookSize.width, height: bookSize.height, transform: `scale(${zoom / 100})` }}
              aria-label="Secure PDF book"
            >
              <div className="relative flex h-full w-full items-stretch" style={{ perspective: "1800px", filter: "drop-shadow(0 12px 20px rgba(0,0,0,.22))" }}>
                {flipDirection && <div className="absolute inset-0 z-0 flex">{underlayPages.map((page, index) => <div key={`underlay-${page ?? "blank"}-${index}`} className="relative h-full min-w-0 flex-1 overflow-hidden bg-white">{page && pageSource(page) && <img src={pageSource(page)!} alt={`Page ${page}`} draggable={false} className="absolute inset-0 h-full w-full select-none object-contain" />}</div>)}</div>}
                {visiblePages.map((page, index) => (
                  <div key={`${page ?? "blank"}-${index}`} className={`relative z-10 h-full min-w-0 flex-1 overflow-hidden bg-white ${wide && index === 0 ? "border-r border-black/20" : ""}`} style={{ boxShadow: wide && index === 0 ? "inset -12px 0 18px -16px rgba(0,0,0,.7)" : wide ? "inset 12px 0 18px -16px rgba(0,0,0,.7)" : undefined }}>
                    {page && pageSource(page) && <img src={pageSource(page)!} alt={`Page ${page}`} draggable={false} className="absolute inset-0 h-full w-full select-none object-contain" />}
                  </div>
                ))}
                {flipDirection && turnedPage && (
                  <div
                    className="absolute inset-y-0 z-10 overflow-hidden bg-white"
                    style={{
                      left: wide ? (flipDirection === "next" ? "50%" : 0) : 0,
                      width: wide ? "50%" : "100%",
                      transformOrigin: wide ? (flipDirection === "next" ? "left center" : "right center") : (flipDirection === "next" ? "left center" : "right center"),
                      transform: flipProgress ? (flipDirection === "next" ? "rotateY(-180deg)" : "rotateY(180deg)") : "rotateY(0deg)",
                      transition: "transform 620ms cubic-bezier(.2,.7,.2,1)",
                      transformStyle: "preserve-3d",
                      boxShadow: "0 0 24px rgba(0,0,0,.3)",
                    }}
                  >
                    <img src={pageSource(displayedFrontPage) ?? ""} alt="Page turning" draggable={false} className="absolute inset-0 h-full w-full select-none object-contain" style={{ backfaceVisibility: "hidden" }} />
                    <img src={pageSource(turnedPage) ?? ""} alt="Next page" draggable={false} className="absolute inset-0 h-full w-full select-none object-contain" style={{ transform: "rotateY(180deg)", backfaceVisibility: "hidden" }} />
                  </div>
                )}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
                  <div className="absolute -inset-[35%] flex rotate-[-28deg] flex-col justify-around opacity-[0.06]">
                    {Array.from({ length: 4 }, (_, index) => <div key={index} className="whitespace-nowrap text-center text-sm font-semibold tracking-wide text-rose-800 sm:text-base">{studentLabel} · {studentLabel} · {studentLabel}</div>)}
                  </div>
                  {wide && <div className="absolute bottom-0 left-1/2 top-0 w-8 -translate-x-1/2 bg-gradient-to-r from-black/10 via-black/5 to-transparent" />}
                </div>
              </div>
            </div>
            {lastPage > 0 && <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[11px] text-white/80">Use arrows or swipe to turn pages</div>}
            <button type="button" aria-label="Previous page" disabled={!documentInfo || firstPage <= 1 || Boolean(flipDirection) || protectedView} onClick={() => void turnTo(previousFirstPage, "previous")} className="absolute left-2 top-1/2 z-20 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-3xl leading-none text-gray-500 shadow hover:bg-white disabled:opacity-30 sm:left-4">‹</button>
            <button type="button" aria-label="Next page" disabled={!documentInfo || nextFirstPage > lastPage || Boolean(flipDirection) || protectedView} onClick={() => void turnTo(nextFirstPage, "next")} className="absolute right-2 top-1/2 z-20 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-3xl leading-none text-gray-500 shadow hover:bg-white disabled:opacity-30 sm:right-4">›</button>
          </>
        )}
      </div>
      <p className="shrink-0 text-center text-[11px] text-zinc-500">The original PDF is served only to the authorized reader. Browser-based protection cannot reliably detect every screenshot or screen recording.</p>
      <style jsx global>{`@media print { .secure-pdf-reader-content { display: none !important; } } .secure-pdf-reader-content:fullscreen { background: #080808; border-radius: 0; } .secure-pdf-reader-content:fullscreen > [aria-label="Secure PDF book"] { max-width: calc(100vw - 112px); max-height: calc(100vh - 48px); }`}</style>
    </Modal>
  );
}
