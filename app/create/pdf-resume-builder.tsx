"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  renderResumePdfHtml,
  type profileToDefaultResumePdfPlan,
} from "../../lib/pdf-resume-templates.mjs";
import type { Lang } from "../../lib/schema";
import { publishedSiteUrl, siteQrDataUrl } from "../../lib/site-qr.mjs";

export type ResumePdfPlanData = ReturnType<typeof profileToDefaultResumePdfPlan>;

interface PdfPreviewCanvasProps {
  plan: ResumePdfPlanData;
  slug?: string;
  avatarUrl?: string;
  lang: Lang;
  autoFit: boolean;
  onAutoFitScale: (scale: number) => void;
  onPagesChange: (pages: number) => void;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
}

/**
 * Embedded live A4 paper preview used directly inside Studio v2's right-hand "A4 PDF" tab.
 */
export function PdfPreviewCanvas({
  plan,
  slug,
  avatarUrl,
  lang,
  autoFit,
  onAutoFitScale,
  onPagesChange,
  iframeRef,
}: PdfPreviewCanvasProps) {
  const zh = lang === "zh";
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [previewScale, setPreviewScale] = useState(0.76);
  const [renderedPages, setRenderedPages] = useState(1);
  const paneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateScale = () => {
      const paneW = paneRef.current?.clientWidth ?? 700;
      const next = Math.min(0.95, Math.max(0.42, (paneW - 36) / 794));
      setPreviewScale(next);
    };
    updateScale();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateScale) : null;
    if (ro && paneRef.current) ro.observe(paneRef.current);
    window.addEventListener("resize", updateScale);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", updateScale);
    };
  }, []);

  useEffect(() => {
    if (!slug) {
      setQrDataUrl("");
      return;
    }
    let active = true;
    siteQrDataUrl(slug)
      .then((src) => {
        if (active) setQrDataUrl(src);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const previewHtml = useMemo(
    () =>
      renderResumePdfHtml(plan, {
        qrDataUrl: slug ? qrDataUrl : "",
        siteUrl: slug ? publishedSiteUrl(slug) : "",
        avatarUrl: avatarUrl || "",
      }),
    [avatarUrl, plan, qrDataUrl, slug],
  );

  const handleLoad = () => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;
    const pageEl = doc.querySelector<HTMLElement>(".page");
    if (!pageEl) return;
    const prevMinH = pageEl.style.minHeight;
    pageEl.style.minHeight = "0px";
    const contentH = Math.ceil(pageEl.scrollHeight);
    pageEl.style.minHeight = prevMinH;

    const A4_H = 1122;
    const currentScale = typeof plan.fitScale === "number" ? plan.fitScale : 1;
    const targetFullPages = Math.floor((contentH - 4) / A4_H);
    const overflowPx = contentH - targetFullPages * A4_H;
    if (autoFit && targetFullPages >= 1 && overflowPx > 4 && overflowPx <= A4_H * 0.45 && currentScale > 0.74) {
      const targetH = targetFullPages * A4_H - 12;
      const targetScale = Math.max(0.74, Number((currentScale * (targetH / contentH)).toFixed(3)));
      if (targetScale < currentScale - 0.01) {
        onAutoFitScale(targetScale);
        return;
      }
    }
    const pages = Math.max(1, Math.ceil((contentH - 6) / A4_H));
    setRenderedPages(pages);
    onPagesChange(pages);
  };

  const a4HeightPx = renderedPages * 1123;

  return (
    <div ref={paneRef} className="af-v2-pdf-pane">
      <div className="af-v2-pdf-status">
        <span>
          {zh ? `实际排版：${renderedPages} 页 A4` : `Actual layout: ${renderedPages} A4 page${renderedPages > 1 ? "s" : ""}`}
        </span>
        {typeof plan.fitScale === "number" && plan.fitScale < 0.99 && (
          <span style={{ color: "var(--accent)", fontWeight: 600 }}>
            · {zh ? `已智能收紧 ${Math.round(plan.fitScale * 100)}% 消除孤行` : `Auto-fitted ${Math.round(plan.fitScale * 100)}%`}
          </span>
        )}
      </div>
      <div
        style={{
          width: Math.round(794 * previewScale),
          height: Math.round(a4HeightPx * previewScale),
          flexShrink: 0,
          position: "relative",
        }}
      >
        <div
          style={{
            width: 794,
            height: a4HeightPx,
            background: "#ffffff",
            boxShadow: "0 16px 40px rgba(15, 23, 42, 0.16)",
            borderRadius: 4,
            overflow: "hidden",
            transform: `scale(${previewScale})`,
            transformOrigin: "top left",
          }}
        >
          <iframe
            ref={iframeRef}
            title="A4 PDF Resume Preview"
            srcDoc={previewHtml}
            onLoad={handleLoad}
            style={{
              width: 794,
              height: a4HeightPx,
              border: "none",
              display: "block",
              background: "#ffffff",
            }}
          />
        </div>
      </div>
    </div>
  );
}
