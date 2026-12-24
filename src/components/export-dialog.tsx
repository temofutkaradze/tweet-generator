"use client";

import { useEffect, useMemo, useState, type RefObject } from "react";
import { Check, Clipboard, Download, LoaderCircle, Share2, X } from "lucide-react";
import { toCanvas } from "html-to-image";
import type { TweetProject } from "@/lib/model";

type ExportFormat = "png" | "jpg" | "webp";
type ExportScale = "1x" | "2x" | "3x" | "4x" | "4k";
type AspectRatio = "original" | "1:1" | "4:5" | "9:16" | "16:9" | "custom";

function getDimensions(aspect: AspectRatio, scale: ExportScale, width: number, height: number, originalWidth: number, originalHeight: number) {
  if (aspect === "custom") return { width, height };
  if (aspect === "original") {
    if (scale === "4k") {
      const factor = 3840 / Math.max(originalWidth, originalHeight);
      return { width: Math.round(originalWidth * factor), height: Math.round(originalHeight * factor) };
    }
    const multiplier = Number.parseInt(scale, 10);
    return { width: Math.round(originalWidth * multiplier), height: Math.round(originalHeight * multiplier) };
  }
  const [ratioWidth, ratioHeight] = aspect.split(":").map(Number);
  if (scale === "4k") {
    const factor = 3840 / Math.max(ratioWidth, ratioHeight);
    return { width: Math.round(ratioWidth * factor), height: Math.round(ratioHeight * factor) };
  }
  const multiplier = Number.parseInt(scale, 10);
  return { width: 1080 * ratioWidth / Math.min(ratioWidth, ratioHeight) * multiplier, height: 1080 * ratioHeight / Math.min(ratioWidth, ratioHeight) * multiplier };
}

async function waitForArtwork(node: HTMLElement) {
  if (document.fonts?.ready) await document.fonts.ready;
  await Promise.all(Array.from(node.querySelectorAll("img")).map(async (image) => {
    if (image.complete) {
      if (image.naturalWidth === 0) throw new Error("An attached image could not be decoded. Try re-uploading that image.");
      return;
    }
    if (typeof image.decode === "function") {
      try { await image.decode(); return; }
      catch { throw new Error("An attached image could not be decoded. Try re-uploading that image."); }
    }
    await new Promise<void>((resolve, reject) => {
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => reject(new Error("An attached image could not be decoded. Try re-uploading that image.")), { once: true });
    });
  }));
  const backgroundLayer = node.querySelector<HTMLElement>(".artboard-background");
  if (backgroundLayer) {
    const match = getComputedStyle(backgroundLayer).backgroundImage.match(/url\(["']?(.*?)["']?\)/);
    if (match?.[1]) {
      const backgroundImage = new Image();
      backgroundImage.src = match[1];
      try { await backgroundImage.decode(); }
      catch { throw new Error("The canvas background image could not be decoded. Try re-uploading it."); }
    }
  }
}

function canvasBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The browser could not create the image file.")), mimeType, quality));
}

export default function ExportDialog({ targetRef, project, onClose }: { targetRef: RefObject<HTMLDivElement | null>; project: TweetProject; onClose: () => void }) {
  const [format, setFormat] = useState<ExportFormat>("png");
  const [scale, setScale] = useState<ExportScale>("2x");
  const [aspect, setAspect] = useState<AspectRatio>("original");
  const [customWidth, setCustomWidth] = useState(1200);
  const [customHeight, setCustomHeight] = useState(1200);
  const [quality, setQuality] = useState(95);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  // Ticked = keep the background around the card. The choice is remembered for next time.
  const [includeBackground, setIncludeBackground] = useState(() => { try { return window.localStorage.getItem("postcraft-export-background") === "1"; } catch { return false; } });
  const cardOnly = !includeBackground;
  const changeBackground = (checked: boolean) => { setIncludeBackground(checked); try { window.localStorage.setItem("postcraft-export-background", checked ? "1" : "0"); } catch { /* the choice just is not remembered */ } };
  const [readyFile, setReadyFile] = useState<File | null>(null);
  const [originalSize, setOriginalSize] = useState({ width: project.appearance.postWidth + 80, height: project.appearance.imageHeight + 240 });

  // "Card only" exports just the post card (and any connected posts) without the canvas around it.
  const getTarget = () => {
    const root = targetRef.current?.firstElementChild as HTMLElement | null | undefined;
    if (!root) return null;
    return (cardOnly ? root.querySelector<HTMLElement>(".tweet-stack") : null) ?? root;
  };

  useEffect(() => {
    const target = getTarget();
    if (!target) return;
    const measure = () => {
      if (target.offsetWidth && target.offsetHeight) setOriginalSize({ width: target.offsetWidth, height: target.offsetHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetRef, cardOnly]);

  const canShare = typeof navigator !== "undefined" && typeof navigator.canShare === "function"
    && navigator.canShare({ files: [new File([""], "post.png", { type: "image/png" })] });

  const dimensions = useMemo(() => getDimensions(aspect, scale, customWidth, customHeight, originalSize.width, originalSize.height), [aspect, scale, customWidth, customHeight, originalSize]);

  // iOS only opens the share sheet straight after a tap; if rendering took too long, ask for one more.
  const shareFile = async (file: File) => {
    try { await navigator.share({ files: [file] }); setReadyFile(null); }
    catch (shareError) {
      const name = shareError instanceof DOMException ? shareError.name : "";
      if (name === "NotAllowedError") setReadyFile(file);
      else if (name !== "AbortError") setError("Sharing failed. Use Download image instead.");
    }
  };

  const renderExport = async (copy = false, share = false) => {
    const target = getTarget();
    if (!target) { setError("The post preview is not ready yet."); return; }
    setBusy(true);
    setError("");
    try {
      await waitForArtwork(target);
      const pixelRatio = Math.max(1, Math.min(8, Math.max(dimensions.width / Math.max(target.offsetWidth, 1), dimensions.height / Math.max(target.offsetHeight, 1))));
      // Safari can leave images blank on the first pass, so warm it up before the real render.
      if (/^((?!chrome|android|crios|fxios).)*safari|iphone|ipad/i.test(navigator.userAgent)) {
        for (let pass = 0; pass < 2; pass += 1) {
          await toCanvas(target, { pixelRatio, cacheBust: true, skipAutoScale: true, style: cardOnly ? { transform: "none" } : undefined });
          await new Promise((resolve) => window.setTimeout(resolve, 150));
        }
      }
      const sourceCanvas = await toCanvas(target, { pixelRatio, cacheBust: true, skipAutoScale: true, style: cardOnly ? { transform: "none" } : undefined });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(dimensions.width));
      canvas.height = Math.max(1, Math.round(dimensions.height));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not prepare the export canvas.");
      context.fillStyle = cardOnly ? project.appearance.background : project.appearance.stageColor || "#eef2f6";
      context.fillRect(0, 0, canvas.width, canvas.height);
      const fit = Math.min(canvas.width / sourceCanvas.width, canvas.height / sourceCanvas.height);
      const drawWidth = sourceCanvas.width * fit;
      const drawHeight = sourceCanvas.height * fit;
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(sourceCanvas, (canvas.width - drawWidth) / 2, (canvas.height - drawHeight) / 2, drawWidth, drawHeight);

      const mimeType = copy ? "image/png" : format === "jpg" ? "image/jpeg" : `image/${format}`;
      const blob = await canvasBlob(canvas, mimeType, quality / 100);
      if (copy) {
        if (!navigator.clipboard || typeof ClipboardItem === "undefined") throw new Error("Image clipboard access is not supported in this browser.");
        await navigator.clipboard.write([new ClipboardItem({ [mimeType]: blob })]);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
        return;
      }
      const fileName = `${project.title.trim().replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-|-$/g, "") || "post"}.${format}`;
      if (share) {
        await shareFile(new File([blob], fileName, { type: mimeType }));
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (exportError) {
      const message = exportError instanceof Error ? exportError.message : "The image could not be exported.";
      setError(message.includes("taint") ? "An attached image could not be read by the browser. Try re-uploading that image." : message);
    } finally { setBusy(false); }
  };

  return (
    <div className="dialog-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="export-dialog" role="dialog" aria-modal="true" aria-labelledby="export-title">
        <div className="dialog-heading"><div><h2 id="export-title">Create your image</h2><p>Sharp, high-resolution artwork from your live preview.</p></div><button className="icon-button" onClick={onClose} aria-label="Close export dialog"><X size={18} /></button></div>
        <div className="export-preview-row"><div className="export-thumb"><div className="export-thumb-post" style={{ background: project.appearance.background }}><i /><span /><span /><b /></div></div><div><strong>{project.title || "Untitled post"}</strong><span>Only the post artwork is included</span></div></div>
        <div className="export-form-grid">
          <label className="field"><span className="field-label">File format</span><select className="select-input" value={format} onChange={(event) => setFormat(event.target.value as ExportFormat)}><option value="png">PNG · Lossless</option><option value="jpg">JPG · Smaller file</option><option value="webp">WebP · Modern format</option></select></label>
          <label className="field"><span className="field-label">Resolution</span><select className="select-input" value={scale} onChange={(event) => setScale(event.target.value as ExportScale)}><option value="1x">1× · Standard</option><option value="2x">2× · High quality</option><option value="3x">3× · Print ready</option><option value="4x">4× · Ultra sharp</option><option value="4k">4K · Long edge 3840px</option></select></label>
          <label className="field"><span className="field-label">Aspect ratio</span><select className="select-input" value={aspect} onChange={(event) => setAspect(event.target.value as AspectRatio)}><option value="original">Original artwork</option><option value="1:1">Square · 1:1</option><option value="4:5">Portrait · 4:5</option><option value="9:16">Story · 9:16</option><option value="16:9">Landscape · 16:9</option><option value="custom">Custom dimensions</option></select></label>
          {aspect === "custom" && <div className="custom-dimensions"><label className="field"><span className="field-label">Width (px)</span><input className="text-input" type="number" min={160} max={8000} value={customWidth} onChange={(event) => setCustomWidth(Math.max(160, Math.min(8000, Number(event.target.value) || 160)))} /></label><label className="field"><span className="field-label">Height (px)</span><input className="text-input" type="number" min={160} max={8000} value={customHeight} onChange={(event) => setCustomHeight(Math.max(160, Math.min(8000, Number(event.target.value) || 160)))} /></label></div>}
          <label className="export-check"><input type="checkbox" checked={includeBackground} onChange={(event) => changeBackground(event.target.checked)} /><span><strong>Include background</strong><small>{includeBackground ? "The background stays around the card, in the chosen aspect ratio." : "Only the card is saved. Tick to keep the background around it."}</small></span></label>
        </div>
        <div className="quality-row"><label htmlFor="export-quality">Image quality <strong>{quality}%</strong></label><input id="export-quality" type="range" min={60} max={100} value={quality} disabled={format === "png"} onChange={(event) => setQuality(Number(event.target.value))} /><span>{format === "png" ? "PNG uses lossless compression" : "Higher quality creates a larger file"}</span></div>
        <div className="export-size-line"><span>Output size</span><strong>{Math.round(dimensions.width).toLocaleString()} × {Math.round(dimensions.height).toLocaleString()} px</strong></div>
        {error && <div className="inline-error" role="alert">{error}</div>}
        <div className="dialog-actions">{canShare && <button className="secondary-button" type="button" onClick={() => void (readyFile ? shareFile(readyFile) : renderExport(false, true))} disabled={busy}><Share2 size={16} />{readyFile ? "Tap again to save" : "Save to Photos / Share"}</button>}<button className="secondary-button" type="button" onClick={() => void renderExport(true)} disabled={busy}>{copied ? <Check size={16} /> : <Clipboard size={16} />}{copied ? "Copied" : "Copy image"}</button><button className="primary-button" type="button" onClick={() => void renderExport()} disabled={busy}>{busy ? <LoaderCircle className="spin-icon" size={16} /> : <Download size={16} />}{busy ? "Rendering image…" : "Download image"}</button></div>
      </section>
    </div>
  );
}
