"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@mis/ui/button";
import { Modal } from "@mis/ui/modal";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";

type DocumentInfo = { pageCount: number };
type Props = {
  open: boolean;
  documentPath: string;
  getAccessToken: () => Promise<string>;
  onClose: () => void;
};
type FlipDirection = "next" | "previous" | null;

export function SecurePdfFlipbook({ open, documentPath, getAccessToken, onClose }: Props) {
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
  const bookRef = useRef<HTMLDivElement>(null);
  const urlsRef = useRef(new Map<number, string>());
  const requestControllersRef = useRef(new Set<AbortController>());
  const flipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadGenerationRef = useRef(0);
  const lastWheelZoomRef = useRef(0);

  const basePath = documentPath;
  const lastPage = documentInfo?.pageCount ?? 0;
  const visiblePages = wide
    ? firstPage === 1 ? [null, 1] : [firstPage, firstPage + 1 <= lastPage ? firstPage + 1 : null]
    : [firstPage];
  const visibleLastPage = Math.max(...visiblePages.filter((page): page is number => page !== null), 1);
  const nextFirstPage = wide ? (firstPage === 1 ? 2 : firstPage + 2) : firstPage + 1;
  const previousFirstPage = wide ? (firstPage <= 2 ? 1 : firstPage - 2) : firstPage - 1;
  const spreadCount = wide ? Math.ceil(Math.max(0, lastPage - 1) / 2) + 1 : lastPage;
  const spreadIndex = wide ? (firstPage === 1 ? 1 : firstPage / 2 + 1) : firstPage;
  const pageLabel = wide && firstPage > 1 && visiblePages[1]
    ? `${firstPage} - ${visiblePages[1]} / ${lastPage}`
    : `${firstPage} / ${lastPage}`;
  const clampZoom = (value: number) => Math.max(50, Math.min(250, Math.round(value / 10) * 10));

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
    const update = () => {
      setWide(media.matches);
      if (media.matches) setFirstPage((current) => current > 1 && current % 2 !== 0 ? current - 1 : current);
    };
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
    const stage = bookRef.current;
    if (!open || !stage) return;
    const onWheel = (event: WheelEvent) => {
      if (!documentInfo || protectedView || event.deltaY === 0) return;
      event.preventDefault();
      const now = performance.now();
      if (now - lastWheelZoomRef.current < 70) return;
      lastWheelZoomRef.current = now;
      setZoom((current) => clampZoom(current + (event.deltaY < 0 ? 10 : -10)));
    };
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [documentInfo, open, protectedView]);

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

  const selectSpread = (index: number) => {
    const target = wide ? (index === 1 ? 1 : (index - 1) * 2) : index;
    void turnTo(target, target >= firstPage ? "next" : "previous");
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void bookRef.current?.closest("[role='dialog']")?.requestFullscreen?.();
  };

  return (
    <Modal open={open} onClose={onClose} className="relative flex h-[94vh] max-h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-3xl bg-white !p-0 font-sans shadow-2xl">
      <button type="button" aria-label="Close reader" onClick={onClose} className="absolute right-4 top-4 z-40 grid size-10 place-items-center rounded-full bg-white/90 text-2xl text-gray-600 shadow-sm hover:bg-white">×</button>

      <div
        ref={bookRef}
        className="secure-pdf-reader-content relative flex min-h-0 flex-1 items-center overflow-auto bg-white p-3 sm:p-6"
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
              className="relative m-auto flex shrink-0 items-center justify-center transition-[width,height] duration-200"
              style={{ width: bookSize.width * zoom / 100, height: bookSize.height * zoom / 100 }}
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
                  {wide && <div className="absolute bottom-0 left-1/2 top-0 w-8 -translate-x-1/2 bg-gradient-to-r from-black/10 via-black/5 to-transparent" />}
                </div>
              </div>
            </div>
            <button type="button" aria-label="Previous page" disabled={!documentInfo || firstPage <= 1 || Boolean(flipDirection) || protectedView} onClick={() => void turnTo(previousFirstPage, "previous")} className="absolute left-2 top-1/2 z-20 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-3xl leading-none text-gray-500 shadow hover:bg-white disabled:opacity-30 sm:left-4">‹</button>
            <button type="button" aria-label="Next page" disabled={!documentInfo || nextFirstPage > lastPage || Boolean(flipDirection) || protectedView} onClick={() => void turnTo(nextFirstPage, "next")} className="absolute right-2 top-1/2 z-20 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-3xl leading-none text-gray-500 shadow hover:bg-white disabled:opacity-30 sm:right-4">›</button>
          </>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 bg-black px-5 py-3 text-white sm:px-7">
        <input aria-label="Go to page" type="range" min={1} max={Math.max(1, spreadCount)} value={spreadIndex} disabled={!documentInfo || Boolean(flipDirection) || protectedView} onChange={(event) => selectSpread(Number(event.target.value))} className="min-w-32 flex-1 accent-white disabled:opacity-50" />
        <span className="min-w-24 text-sm font-semibold tabular-nums">{documentInfo ? pageLabel : "Loading pages"}</span>
        <div className="ml-auto flex items-center gap-3">
          <button type="button" aria-label="Zoom out" disabled={!documentInfo || protectedView || zoom <= 50} onClick={() => setZoom((value) => clampZoom(value - 10))} className="grid size-8 place-items-center text-2xl disabled:opacity-40">−</button>
          <input aria-label="Zoom" type="range" min={50} max={250} step={10} value={zoom} disabled={!documentInfo || protectedView} onChange={(event) => setZoom(clampZoom(Number(event.target.value)))} className="w-20 accent-white sm:w-28" />
          <button type="button" aria-label="Zoom in" disabled={!documentInfo || protectedView || zoom >= 250} onClick={() => setZoom((value) => clampZoom(value + 10))} className="grid size-8 place-items-center text-2xl disabled:opacity-40">+</button>
          <span className="min-w-11 text-right text-xs tabular-nums">{zoom}%</span>
          <button type="button" aria-label="Toggle fullscreen" onClick={toggleFullscreen} className="grid size-8 place-items-center text-xl" title="Fullscreen">⛶</button>
        </div>
      </div>
      <style jsx global>{`@media print { .secure-pdf-reader-content { display: none !important; } } [role="dialog"]:fullscreen { box-sizing: border-box !important; width: 100vw !important; max-width: 100vw !important; height: 100vh !important; max-height: 100vh !important; margin: 0 !important; padding: 16px !important; border-radius: 0 !important; background: #080808 !important; color: #fff !important; } [role="dialog"]:fullscreen .secure-pdf-reader-content { border-radius: 0; background: #080808; }`}</style>
    </Modal>
  );
}
