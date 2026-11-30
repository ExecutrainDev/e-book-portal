"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PageFlip as PageFlipType } from "page-flip";
import { Button } from "@mis/ui/button";
import { LordIcon } from "@mis/ui/lord-icon";

type Props = {
  documentPath: string;
  documentTitle: string;
  getAccessToken: () => Promise<string>;
  watermarkText?: string;
  onClose?: () => void;
  isStandaloneTab?: boolean;
};

type DocumentInfo = { pageCount: number };

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";

const PLACEHOLDER_PAGE =
  "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='1130' viewBox='0 0 800 1130'%3E%3Crect width='100%25' height='100%25' fill='%23171717'/%3E%3Cg fill='%2352525b' font-family='sans-serif' text-anchor='middle'%3E%3Ccircle cx='400' cy='520' r='28' fill='%2327272a'/%3E%3Ctext x='400' y='575' font-size='15'%3ELoading page...%3C/text%3E%3C/g%3E%3C/svg%3E";

export function PageFlipReader({
  documentPath,
  documentTitle,
  getAccessToken,
  watermarkText = "ExecuTrain Student Portal",
  onClose,
  isStandaloneTab = false,
}: Props) {
  const [documentInfo, setDocumentInfo] = useState<DocumentInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentPage, setCurrentPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isProtected, setIsProtected] = useState(false);
  const [pagesLoadedCount, setPagesLoadedCount] = useState(0);
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("landscape");
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({ width: 680, height: 920 });

  const containerRef = useRef<HTMLDivElement>(null);
  const pageFlipRef = useRef<PageFlipType | null>(null);
  const blobUrlsRef = useRef<string[]>([]);
  const abortControllersRef = useRef<AbortController[]>([]);
  const rootContainerRef = useRef<HTMLDivElement>(null);
  const currentPageRef = useRef(0);
  const dimensionsRef = useRef<{ width: number; height: number }>({ width: 680, height: 920 });

  const cleanTitle = documentTitle.replace(/\.(pdf|epub)$/i, "").trim();

  // Dynamic viewport sizing for a prominent, crisp book
  useEffect(() => {
    function updateDimensions() {
      if (typeof window === "undefined") return;
      const isMobile = window.innerWidth < 768;
      if (isMobile) {
        const w = Math.min(window.innerWidth - 32, 440);
        dimensionsRef.current = { width: w, height: Math.round(w * 1.414) };
        setDimensions({ width: w, height: Math.round(w * 1.414) });
        return;
      }
      // Available height minus header (56px) and footer (56px) plus margins
      const availH = Math.max(540, window.innerHeight - 130);
      const availW = Math.max(760, window.innerWidth - 64);
      // Spread width is 2 pages ≈ 2 * (height * 0.74) = 1.48 * height
      const maxHByWidth = availW / 1.48;
      const targetH = Math.min(940, Math.floor(Math.min(availH, maxHByWidth)));
      const targetPageW = Math.round(targetH * 0.74);
      dimensionsRef.current = { width: targetPageW, height: targetH };
      setDimensions({ width: targetPageW, height: targetH });
    }

    updateDimensions();
    window.addEventListener("resize", updateDimensions);
    return () => window.removeEventListener("resize", updateDimensions);
  }, []);

  // Fetch document info (page count)
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadInfo() {
      setLoading(true);
      setError("");
      try {
        const token = await getAccessToken();
        const response = await fetch(`${API_BASE}${documentPath}`, {
          headers: { Authorization: `Bearer ${token}`, "x-active-role": "student" },
          cache: "no-store",
          signal: controller.signal,
        });
        const body = (await response.json().catch(() => null)) as {
          item?: DocumentInfo;
          error?: { message?: string };
          message?: string;
        } | null;

        if (!response.ok || !body?.item?.pageCount) {
          throw new Error(body?.error?.message ?? body?.message ?? "Unable to load document information");
        }

        if (active) {
          setDocumentInfo(body.item);
          setTotalPages(body.item.pageCount);
        }
      } catch (cause) {
        if (active && !controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "Unable to open document");
          setLoading(false);
        }
      }
    }

    void loadInfo();
    return () => {
      active = false;
      controller.abort();
    };
  }, [documentPath, getAccessToken]);

  // Initialize PageFlip instance with crisp canvas configuration and clear background
  const initFlipbook = useCallback(
    async (images: string[]) => {
      if (!containerRef.current) return;

      // Dynamically import PageFlip to prevent SSR issues in Next.js
      const { PageFlip } = await import("page-flip");

      if (pageFlipRef.current) {
        pageFlipRef.current.destroy();
        pageFlipRef.current = null;
      }

      // Clean container children
      containerRef.current.innerHTML = "";

      const bookDiv = document.createElement("div");
      bookDiv.className = "page-flip-book-wrapper";
      bookDiv.style.width = "100%";
      bookDiv.style.height = "100%";
      containerRef.current.appendChild(bookDiv);

      const pageFlip = new PageFlip(bookDiv, {
        width: dimensionsRef.current.width,
        height: dimensionsRef.current.height,
        size: "stretch",
        minWidth: 320,
        maxWidth: 1800,
        minHeight: 440,
        maxHeight: 2400,
        maxShadowOpacity: 0.5,
        showCover: true,
        mobileScrollSupport: false,
        flippingTime: 650,
        usePortrait: true,
        startPage: currentPageRef.current,
        drawShadow: true,
        showPageCorners: true,
        swipeDistance: 25,
        clickEventForward: true,
        useMouseEvents: true,
      });

      pageFlip.on("flip", (e: { data: unknown }) => {
        const newPage = typeof e.data === "number" ? e.data : 0;
        currentPageRef.current = newPage;
        setCurrentPage(newPage);
      });

      pageFlip.on("changeOrientation", (e: { data: unknown }) => {
        setOrientation(e.data as "portrait" | "landscape");
      });

      pageFlip.loadFromImages(images);

      // Scale canvas backing store for HiDPI / zoom clarity so 1555x2200 page images are not downscaled to 1x CSS pixels
      const renderScale = Math.min(3, Math.max(window.devicePixelRatio || 1, 2.5));
      try {
        const ui = (pageFlip as unknown as { getUI: () => { resizeCanvas?: () => void; canvas?: HTMLCanvasElement } }).getUI();
        if (ui && typeof ui.resizeCanvas === "function" && ui.canvas) {
          const origResize = ui.resizeCanvas.bind(ui);
          ui.resizeCanvas = function () {
            origResize();
            if (!this.canvas) return;
            const cssW = this.canvas.width;
            const cssH = this.canvas.height;
            this.canvas.width = Math.round(cssW * renderScale);
            this.canvas.height = Math.round(cssH * renderScale);
            const ctx = this.canvas.getContext("2d");
            if (ctx) {
              ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = "high";
            }
          };
          ui.resizeCanvas();
        }
      } catch {
        // Fallback to default canvas sizing
      }

      // Override render.clear to clear canvas transparently instead of filling solid white on left side of cover
      try {
        const render = (pageFlip as unknown as { getRender: () => { clear: () => void; ctx: CanvasRenderingContext2D; canvas: HTMLCanvasElement } }).getRender();
        if (render && render.ctx) {
          render.clear = function () {
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
          };
        }
      } catch {
        // Fallback to default render
      }

      pageFlipRef.current = pageFlip;
    },
    []
  );

  // Update canvas layout on dimension change without resetting page state
  useEffect(() => {
    if (pageFlipRef.current) {
      pageFlipRef.current.update();
      if (currentPageRef.current > 0) {
        pageFlipRef.current.turnToPage(currentPageRef.current);
      }
    }
  }, [dimensions]);

  // Progressive page loading: loads cover & initial spreads first, streams rest in background
  useEffect(() => {
    if (!documentInfo?.pageCount) return;

    let active = true;
    const pageCount = documentInfo.pageCount;
    const urls: string[] = new Array(pageCount).fill(PLACEHOLDER_PAGE);
    blobUrlsRef.current = new Array(pageCount).fill("");

    async function fetchSinglePage(pageNum: number, token: string) {
      if (pageNum < 1 || pageNum > pageCount) return null;
      const idx = pageNum - 1;
      if (blobUrlsRef.current[idx]) return blobUrlsRef.current[idx];

      const controller = new AbortController();
      abortControllersRef.current.push(controller);

      try {
        const res = await fetch(`${API_BASE}${documentPath}/pages/${pageNum}`, {
          headers: { Authorization: `Bearer ${token}`, "x-active-role": "student" },
          cache: "force-cache",
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`Failed to load page ${pageNum}`);
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        if (!active) {
          URL.revokeObjectURL(objUrl);
          return null;
        }

        blobUrlsRef.current[idx] = objUrl;
        urls[idx] = objUrl;
        setPagesLoadedCount((prev) => prev + 1);

        // Update active page canvas image dynamically if PageFlip is already initialized
        if (pageFlipRef.current) {
          try {
            const pageObj = pageFlipRef.current.getPage(idx) as unknown as { image?: HTMLImageElement; isLoad?: boolean } | undefined;
            if (pageObj?.image) {
              pageObj.isLoad = false;
              pageObj.image.onload = () => {
                pageObj.isLoad = true;
                pageFlipRef.current?.update();
              };
              pageObj.image.src = objUrl;
            }
          } catch {
            // Page object may still be preparing
          }
        }
        return objUrl;
      } catch (err) {
        if (controller.signal.aborted) return null;
        console.warn(`Could not load page ${pageNum}`, err);
        return null;
      }
    }

    async function startProgressiveLoad() {
      try {
        const token = await getAccessToken();

        // 1. Fast initial burst: preload first 6 pages so book opens instantly (~1 second)
        const initialPagesCount = Math.min(6, pageCount);
        const initialBatchPromises: Promise<string | null>[] = [];
        for (let p = 1; p <= initialPagesCount; p++) {
          initialBatchPromises.push(fetchSinglePage(p, token));
        }

        await Promise.all(initialBatchPromises);
        if (!active) return;

        // Initialize flipbook immediately with available initial pages + placeholders
        await initFlipbook(urls);
        setLoading(false);

        // 2. Stream subsequent pages in background batches
        const remainingBatchSize = 4;
        for (let i = initialPagesCount + 1; i <= pageCount; i += remainingBatchSize) {
          if (!active) break;
          const batch: Promise<string | null>[] = [];
          for (let b = i; b < i + remainingBatchSize && b <= pageCount; b++) {
            if (!blobUrlsRef.current[b - 1]) {
              batch.push(fetchSinglePage(b, token));
            }
          }
          await Promise.all(batch);
        }
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Failed to load document pages");
          setLoading(false);
        }
      }
    }

    void startProgressiveLoad();

    return () => {
      active = false;
      abortControllersRef.current.forEach((c) => c.abort());
      abortControllersRef.current = [];
      blobUrlsRef.current.forEach((u) => u && URL.revokeObjectURL(u));
      blobUrlsRef.current = [];
      if (pageFlipRef.current) {
        pageFlipRef.current.destroy();
        pageFlipRef.current = null;
      }
    };
  }, [documentInfo, documentPath, getAccessToken, initFlipbook]);

  // On-demand priority fetch when user navigates near pages not yet fetched
  useEffect(() => {
    if (!documentInfo?.pageCount || loading) return;
    const pageCount = documentInfo.pageCount;
    const targetPages = [currentPage + 1, currentPage + 2, currentPage + 3, currentPage, currentPage - 1];

    async function loadAroundCurrent() {
      try {
        const token = await getAccessToken();
        for (const p of targetPages) {
          if (p >= 1 && p <= pageCount && !blobUrlsRef.current[p - 1]) {
            void fetch(`${API_BASE}${documentPath}/pages/${p}`, {
              headers: { Authorization: `Bearer ${token}`, "x-active-role": "student" },
              cache: "force-cache",
            })
              .then((r) => (r.ok ? r.blob() : null))
              .then((blob) => {
                if (!blob) return;
                const objUrl = URL.createObjectURL(blob);
                blobUrlsRef.current[p - 1] = objUrl;
                const pageObj = pageFlipRef.current?.getPage(p - 1) as unknown as { image?: HTMLImageElement; isLoad?: boolean } | undefined;
                if (pageObj?.image) {
                  pageObj.isLoad = false;
                  pageObj.image.onload = () => {
                    pageObj.isLoad = true;
                    pageFlipRef.current?.update();
                  };
                  pageObj.image.src = objUrl;
                }
              })
              .catch(() => undefined);
          }
        }
      } catch {
        // Ignore background prefetch error
      }
    }

    void loadAroundCurrent();
  }, [currentPage, documentInfo, documentPath, getAccessToken, loading]);

  // Anti-download, print & comprehensive screenshot interception (blur, Snipping Tool, PrintScreen)
  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => e.preventDefault();

    // Trigger paused screen immediately if window loses focus (e.g. Win+Shift+S snipping tool or switching apps)
    const handleBlur = () => {
      setIsProtected(true);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // Intercept PrintScreen
      if (e.key === "PrintScreen" || e.code === "PrintScreen" || e.keyCode === 44) {
        e.preventDefault();
        setIsProtected(true);
      }
      // Intercept Ctrl+P / Cmd+P
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        setIsProtected(true);
      }
      // Intercept Ctrl+S / Cmd+S
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
      }
      // Keyboard page turn shortcuts
      if (!isProtected && pageFlipRef.current) {
        if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") {
          e.preventDefault();
          pageFlipRef.current.flipNext();
        } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
          e.preventDefault();
          pageFlipRef.current.flipPrev();
        } else if (e.key === "Home") {
          e.preventDefault();
          pageFlipRef.current.flip(0);
        } else if (e.key === "End" && totalPages > 0) {
          e.preventDefault();
          pageFlipRef.current.flip(totalPages - 1);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "PrintScreen" || e.code === "PrintScreen" || e.keyCode === 44) {
        setIsProtected(true);
        try {
          if (navigator.clipboard?.writeText) {
            void navigator.clipboard.writeText("");
          }
        } catch {
          // Ignore clipboard error
        }
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        setIsProtected(true);
      }
    };

    const handleFullscreenChange = () => {
      const isFull = Boolean(document.fullscreenElement);
      setIsFullscreen(isFull);
      if (pageFlipRef.current) {
        setTimeout(() => {
          pageFlipRef.current?.update();
          if (currentPageRef.current >= 0) {
            pageFlipRef.current?.turnToPage(currentPageRef.current);
          }
        }, 60);
      }
    };

    window.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    document.addEventListener("visibilitychange", handleVisibility);
    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      window.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      document.removeEventListener("visibilitychange", handleVisibility);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [isProtected, totalPages]);

  // Flip controls
  const handleFlipPrev = () => {
    if (pageFlipRef.current) pageFlipRef.current.flipPrev();
  };

  const handleFlipNext = () => {
    if (pageFlipRef.current) pageFlipRef.current.flipNext();
  };

  const handleJumpToPage = (targetIndex: number) => {
    if (pageFlipRef.current && targetIndex >= 0 && targetIndex < totalPages) {
      currentPageRef.current = targetIndex;
      if (Math.abs(targetIndex - currentPage) === 1) {
        if (targetIndex > currentPage) {
          pageFlipRef.current.flipNext();
        } else {
          pageFlipRef.current.flipPrev();
        }
      } else {
        pageFlipRef.current.flip(targetIndex);
      }
    }
  };

  const toggleFullscreen = () => {
    if (pageFlipRef.current) {
      currentPageRef.current = pageFlipRef.current.getCurrentPageIndex();
    }
    if (!document.fullscreenElement) {
      void (rootContainerRef.current ?? document.documentElement).requestFullscreen();
    } else {
      void document.exitFullscreen();
    }
  };

  const clampZoom = (val: number) => Math.max(50, Math.min(200, Math.round(val / 10) * 10));

  // Page display label calculation
  const getPageDisplay = () => {
    if (!totalPages) return "Loading...";
    if (orientation === "portrait" || currentPage === 0 || currentPage === totalPages - 1) {
      return `Page ${currentPage + 1} of ${totalPages}`;
    }
    const rightPage = Math.min(currentPage + 2, totalPages);
    return `Pages ${currentPage + 1}-${rightPage} of ${totalPages}`;
  };

  // Calculate horizontal shift so Cover (page 0) and Back Cover are centered as a 1-page book
  const isCover = orientation === "landscape" && currentPage === 0;
  const isBackCover = orientation === "landscape" && totalPages > 1 && currentPage === totalPages - 1;
  const horizontalShiftPx = isCover ? -dimensions.width / 2 : isBackCover ? dimensions.width / 2 : 0;

  const handleBackClick = () => {
    window.close();
    setTimeout(() => {
      if (onClose) {
        onClose();
      } else {
        window.location.href = "/e-courseware";
      }
    }, 150);
  };

  return (
    <div
      ref={rootContainerRef}
      className="fixed inset-0 z-50 flex h-screen w-screen flex-col overflow-hidden bg-neutral-950 font-sans text-neutral-100 select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Top Header: Title on Left, Absolutely Centered Pagination in Middle, Fullscreen on Right */}
      <header className="relative flex h-14 shrink-0 items-center justify-between border-b border-neutral-800 bg-neutral-900/90 px-4 backdrop-blur-md">
        {/* Left: Close/Back button with LordIcon + Clean Title */}
        <div className="flex items-center gap-2.5 min-w-0 z-20 max-w-[200px] sm:max-w-xs md:max-w-sm">
          <button
            type="button"
            onClick={handleBackClick}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-neutral-300 hover:bg-neutral-700 hover:text-white transition-colors cursor-pointer"
            title="Close Tab"
          >
            <LordIcon src="chevron-left" size={18} trigger="hover" colors="primary:#e4e4e7,secondary:#e4e4e7" />
          </button>
          <h1 className="text-sm font-medium text-neutral-100 truncate" title={cleanTitle}>
            {cleanTitle}
          </h1>
        </div>

        {/* Center: Absolutely Centered Pagination & Pages Slider with LordIcon Chevrons */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center gap-1.5 sm:gap-2.5 z-10 pointer-events-auto">
          <button
            type="button"
            disabled={currentPage <= 0 || loading}
            onClick={() => handleJumpToPage(0)}
            className="hidden lg:flex rounded-lg px-2 py-1 text-xs font-normal text-neutral-400 hover:bg-neutral-800 hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
          >
            Cover
          </button>

          <button
            type="button"
            disabled={currentPage <= 0 || loading}
            onClick={handleFlipPrev}
            className="flex items-center gap-0.5 rounded-full bg-neutral-800 px-2 sm:px-2.5 py-1 text-xs font-medium text-neutral-300 hover:bg-neutral-700 hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
            title="Previous Page"
          >
            <LordIcon src="chevron-left" size={16} trigger="hover" colors="primary:#d4d4d8,secondary:#d4d4d8" />
            <span className="hidden sm:inline">Prev</span>
          </button>

          <input
            type="range"
            min={0}
            max={Math.max(0, totalPages - 1)}
            value={currentPage}
            disabled={loading || totalPages <= 1}
            onChange={(e) => handleJumpToPage(Number(e.target.value))}
            className="w-20 sm:w-32 md:w-44 accent-rose-500 cursor-pointer disabled:opacity-40"
          />

          <span className="text-xs font-medium text-neutral-300 tabular-nums whitespace-nowrap min-w-20 sm:min-w-28 text-center">
            {getPageDisplay()}
          </span>

          <button
            type="button"
            disabled={currentPage >= totalPages - 1 || loading}
            onClick={handleFlipNext}
            className="flex items-center gap-0.5 rounded-full bg-neutral-800 px-2 sm:px-2.5 py-1 text-xs font-medium text-neutral-300 hover:bg-neutral-700 hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
            title="Next Page"
          >
            <span className="hidden sm:inline">Next</span>
            <LordIcon src="chevron-right" size={16} trigger="hover" colors="primary:#d4d4d8,secondary:#d4d4d8" />
          </button>

          <button
            type="button"
            disabled={currentPage >= totalPages - 1 || loading}
            onClick={() => handleJumpToPage(totalPages - 1)}
            className="hidden lg:flex rounded-lg px-2 py-1 text-xs font-normal text-neutral-400 hover:bg-neutral-800 hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
          >
            End
          </button>
        </div>

        {/* Right: Fullscreen Toggle with Reliable Expand/Shrink SVG Icons */}
        <div className="flex items-center justify-end z-20 shrink-0">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="flex size-9 items-center justify-center rounded-full bg-neutral-800 border border-neutral-700 text-neutral-300 hover:bg-neutral-700 hover:text-white transition-colors cursor-pointer"
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
          >
            {isFullscreen ? (
              /* Exit Fullscreen Icon */
              <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 4v4H5m0 0l4-4M15 4v4h4m0 0l-4-4M9 20v-4H5m0 0l4 4M15 20v-4h4m0 0l-4 4" />
              </svg>
            ) : (
              /* Enter Fullscreen Icon */
              <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M4 8V4m0 0h4M4 4l5 5m11-5h-4m4 0v4m0-4l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
              </svg>
            )}
          </button>
        </div>
      </header>

      {/* Main Flipbook Stage */}
      <main className="relative flex flex-1 items-center justify-center overflow-auto p-4 sm:p-6 bg-neutral-950">
        {/* Loading Overlay */}
        {loading && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-neutral-950/90 text-neutral-300">
            <div className="size-10 animate-spin rounded-full border-2 border-rose-500 border-t-transparent" />
            <p className="text-sm font-medium">Preparing interactive flipbook…</p>
            {totalPages > 0 && (
              <span className="text-xs font-normal text-neutral-500 tabular-nums">
                Loading pages: {pagesLoadedCount} / {totalPages}
              </span>
            )}
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="absolute top-6 inset-x-6 z-40 mx-auto max-w-lg rounded-2xl bg-rose-950/90 border border-rose-800 p-4 text-center text-rose-200">
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}

        {/* Reading Paused Screen: Exact requested title "Reading Paused" without description, using Red Button Component */}
        {isProtected && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-neutral-950/98 p-6 text-center text-white backdrop-blur-xl">
            <div className="size-16 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-rose-500 shadow-xl">
              <LordIcon src="info-circle" size={34} trigger="loop" colors="primary:#de1641,secondary:#de1641" />
            </div>
            <h2 className="text-xl font-medium text-white tracking-wide">Reading Paused</h2>
            <Button
              variant="primary"
              size="default"
              onClick={() => setIsProtected(false)}
              className="mt-2 !px-8 shadow-xl shadow-rose-950/50"
            >
              Resume Reading
            </Button>
          </div>
        )}

        {/* Book Container with Dynamic Centering (Single Page on Cover) and Zoom Transform */}
        <div
          className="relative flex items-center justify-center transition-all duration-300 ease-out"
          style={{
            transform: `scale(${zoom / 100}) translateX(${horizontalShiftPx}px)`,
            transformOrigin: "center center",
            opacity: isProtected ? 0 : 1,
            filter: isProtected ? "blur(40px)" : "none",
            pointerEvents: isProtected ? "none" : "auto",
          }}
        >
          {/* PageFlip Canvas Mounting Node */}
          <div
            ref={containerRef}
            className="page-flip-container shadow-2xl"
            style={{
              width: `${dimensions.width * 2}px`,
              height: `${dimensions.height}px`,
              maxWidth: "96vw",
              maxHeight: "calc(100vh - 130px)",
            }}
          />
        </div>

        {/* Floating Left / Right Flip Buttons using LordIcon Chevrons */}
        {!loading && (
          <>
            <button
              type="button"
              aria-label="Previous page"
              disabled={currentPage <= 0}
              onClick={handleFlipPrev}
              className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-20 flex size-12 items-center justify-center rounded-full bg-neutral-900/80 border border-neutral-700 text-neutral-200 shadow-xl backdrop-blur-md hover:bg-neutral-800 hover:text-white disabled:opacity-20 transition-all cursor-pointer"
            >
              <LordIcon src="chevron-left" size={24} trigger="hover" colors="primary:#ffffff,secondary:#ffffff" />
            </button>

            <button
              type="button"
              aria-label="Next page"
              disabled={currentPage >= totalPages - 1}
              onClick={handleFlipNext}
              className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-20 flex size-12 items-center justify-center rounded-full bg-neutral-900/80 border border-neutral-700 text-neutral-200 shadow-xl backdrop-blur-md hover:bg-neutral-800 hover:text-white disabled:opacity-20 transition-all cursor-pointer"
            >
              <LordIcon src="chevron-right" size={24} trigger="hover" colors="primary:#ffffff,secondary:#ffffff" />
            </button>
          </>
        )}
      </main>

      {/* Bottom Footer: Zoom Controls in the Middle Bottom */}
      <footer className="flex h-14 shrink-0 items-center justify-center border-t border-neutral-800 bg-neutral-900/90 px-4 sm:px-8 backdrop-blur-md">
        <div className="flex items-center gap-2 sm:gap-3 rounded-full bg-neutral-800/80 px-3.5 py-1.5 border border-neutral-700/60 shadow-lg">
          <button
            type="button"
            aria-label="Zoom out"
            disabled={zoom <= 50 || loading}
            onClick={() => setZoom((z) => clampZoom(z - 10))}
            className="flex size-7 items-center justify-center rounded-full text-base font-medium text-neutral-300 hover:bg-neutral-700 hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
            title="Zoom Out (−10%)"
          >
            −
          </button>

          <input
            type="range"
            min={50}
            max={200}
            step={10}
            value={zoom}
            disabled={loading}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-20 sm:w-32 accent-rose-500 cursor-pointer disabled:opacity-40"
            title={`Zoom: ${zoom}%`}
          />

          <button
            type="button"
            aria-label="Zoom in"
            disabled={zoom >= 200 || loading}
            onClick={() => setZoom((z) => clampZoom(z + 10))}
            className="flex size-7 items-center justify-center rounded-full text-base font-medium text-neutral-300 hover:bg-neutral-700 hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
            title="Zoom In (+10%)"
          >
            +
          </button>

          <button
            type="button"
            onClick={() => setZoom(100)}
            className="min-w-10 text-center px-2 py-0.5 rounded text-xs font-normal tabular-nums text-neutral-300 hover:bg-neutral-700 hover:text-white transition-colors cursor-pointer"
            title="Click to reset zoom to 100%"
          >
            {zoom}%
          </button>

          <div className="h-4 w-px bg-neutral-700 mx-0.5" />

          <button
            type="button"
            onClick={() => setZoom(100)}
            className="text-[11px] font-normal text-neutral-400 hover:text-white px-1.5 py-0.5 transition-colors cursor-pointer"
            title="Fit to Screen"
          >
            Fit
          </button>
        </div>
      </footer>

      {/* Global Print Protection and High-DPI Canvas Rendering Styles */}
      <style jsx global>{`
        @media print {
          body,
          html,
          div {
            display: none !important;
            visibility: hidden !important;
          }
        }
        .page-flip-container {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .page-flip-container canvas {
          border-radius: 4px;
          box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.85);
          image-rendering: -webkit-optimize-contrast;
          image-rendering: high-quality;
          backface-visibility: hidden;
          transform: translateZ(0);
        }
        .page-flip-book-wrapper {
          position: relative;
          display: block;
          margin: auto;
        }
      `}</style>
    </div>
  );
}
