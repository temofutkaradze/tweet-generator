/* eslint @next/next/no-img-element: off -- The post renderer keeps uploaded image bytes intact for export. */
import { BarChart3, Bookmark, Heart, MessageCircle, MoreHorizontal, Repeat2, Share } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { compactNumber, type MediaItem, type MetricKey, type TweetProject } from "@/lib/model";

function textWithLinks(text: string, accent: string): ReactNode[] {
  const pieces = text.split(/(https?:\/\/[^\s]+|@[\w]+|#[\w]+)/g);
  return pieces.map((piece, index) => {
    if (/^(https?:\/\/|@|#)/.test(piece)) return <span key={index} style={{ color: accent }}>{piece}</span>;
    return <span key={index}>{piece}</span>;
  });
}

function Avatar({ src, name, size }: { src?: string; name: string; size: number }) {
  return src ? (
    // The uploaded image is intentionally rendered as an image so the export can preserve its original resolution.
    <img className="tweet-avatar" src={src} alt="" style={{ width: size, height: size }} />
  ) : (
    <div className="tweet-avatar avatar-fallback" style={{ width: size, height: size }} aria-hidden="true">
      {name.split(/\s+/).filter(Boolean).map((word) => word[0]).join("").slice(0, 2).toUpperCase() || "A"}
    </div>
  );
}

// A solid scalloped seal with a white tick, drawn as plain shapes so it stays crisp in exports.
function VerifiedBadge({ color }: { color: string }) {
  return (
    <svg className="verified-badge" viewBox="0 0 24 24" role="img" aria-label="Verified account">
      <g fill={color}>
        <circle cx="12" cy="12" r="8.5" />
        {Array.from({ length: 8 }, (_, index) => {
          const angle = (index * Math.PI) / 4;
          return <circle key={index} cx={(12 + 7 * Math.cos(angle)).toFixed(2)} cy={(12 + 7 * Math.sin(angle)).toFixed(2)} r="3.8" />;
        })}
      </g>
      <path d="M7.5 12.3l3 3 6-6.3" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type ChangeMedia = (id: string, changes: Partial<MediaItem>) => void;
type Point = { x: number; y: number };

function toPercent(position: string): [number, number] {
  const named: Record<string, [number, number]> = { center: [50, 50], top: [50, 0], bottom: [50, 100], left: [0, 50], right: [100, 50] };
  if (named[position]) return named[position];
  const [x, y] = position.split(" ").map((part) => Number.parseFloat(part));
  return [Number.isFinite(x) ? x : 50, Number.isFinite(y) ? y : 50];
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const middle = (points: Point[]): Point => ({ x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length });
const spread = (points: Point[]) => points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0;

// One finger (or the mouse) moves the photo, two fingers zoom it, a tap opens the photo tools.
function MediaCell({ item, onChange, onTap }: { item: MediaItem; onChange?: ChangeMedia; onTap?: () => void }) {
  const cellRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const start = useRef<{ center: Point; distance: number; item: MediaItem } | null>(null);
  const moved = useRef(false);

  useEffect(() => {
    const cell = cellRef.current;
    if (!cell || !onChange) return;
    // Stops iOS Safari from zooming the whole page while pinching a photo.
    const block = (event: Event) => event.preventDefault();
    cell.addEventListener("gesturestart", block);
    return () => cell.removeEventListener("gesturestart", block);
  }, [onChange]);

  const rebase = () => {
    const points = [...pointers.current.values()];
    start.current = points.length ? { center: middle(points), distance: spread(points), item } : null;
  };

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.size) moved.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    rebase();
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    if (!onChange || !from || !pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...pointers.current.values()];
    const center = middle(points);
    const dx = center.x - from.center.x;
    const dy = center.y - from.center.y;
    const factor = from.distance && points.length > 1 ? spread(points) / from.distance : 1;
    if (!moved.current && Math.hypot(dx, dy) < 5 && Math.abs(factor - 1) < 0.03) return;
    moved.current = true;

    let { fit, zoom } = from.item;
    // Pinching in past the filled frame shows the whole photo; pinching out fills the frame again.
    if (fit === "cover" && zoom * factor < 0.85) { fit = "contain"; zoom = 1; }
    else if (fit === "contain" && factor > 1.15) { fit = "cover"; zoom = 1; }
    else if (fit === "cover") zoom = Math.round(clamp(zoom * factor, 1, 3) * 100) / 100;

    const rect = event.currentTarget.getBoundingClientRect();
    const image = event.currentTarget.querySelector("img");
    let [x, y] = toPercent(from.item.position);
    if (image?.naturalWidth) {
      const ratios = [rect.width / image.naturalWidth, rect.height / image.naturalHeight];
      const scale = (fit === "cover" ? Math.max(...ratios) : Math.min(...ratios)) * zoom;
      const overflowX = image.naturalWidth * scale - rect.width;
      const overflowY = image.naturalHeight * scale - rect.height;
      // The photo follows the finger exactly.
      if (Math.abs(overflowX) > 1) x = clamp(x - (dx / overflowX) * 100, 0, 100);
      if (Math.abs(overflowY) > 1) y = clamp(y - (dy / overflowY) * 100, 0, 100);
    }
    onChange(item.id, { fit, zoom, position: `${Math.round(x * 10) / 10}% ${Math.round(y * 10) / 10}%` });
  };

  const up = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    if (!pointers.current.size && !moved.current && event.type === "pointerup") onTap?.();
    rebase();
  };

  const handlers = onChange ? { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } : {};
  return (
    <div className={`media-cell ${onChange ? "is-draggable" : ""}`} ref={cellRef} {...handlers}>
      <img
        src={item.src}
        alt="Post attachment"
        draggable={false}
        decoding="sync"
        style={{ objectFit: item.fit, objectPosition: item.position, transformOrigin: item.position, transform: item.zoom === 1 ? undefined : `scale(${item.zoom})` }}
      />
    </div>
  );
}

function mediaGridShape(count: number, layout: TweetProject["appearance"]["mediaLayout"]) {
  if (layout === "row") return { cols: count, rows: 1 };
  if (layout === "column") return { cols: 1, rows: count };
  if (count === 1) return { cols: 1, rows: 1 };
  if (count === 2) return { cols: 2, rows: 1 };
  return { cols: 2, rows: 2 };
}

/** Photo shape describes ONE photo; the area is built from the photos' layout so two 9:16 photos sit side by side as two 9:16 photos. */
function MediaGrid({ media, appearance, cardFixed, onChange, onTap }: { media: MediaItem[]; appearance: TweetProject["appearance"]; cardFixed?: boolean; onChange?: ChangeMedia; onTap?: () => void }) {
  if (!media.length) return null;
  const items = media.slice(0, 12);
  const many = items.length > 4;
  const natural = Boolean(appearance.mediaNatural) && items.length === 1;
  const [ratioW, ratioH] = (appearance.mediaRatio ?? "auto").split(":").map(Number);
  const custom = appearance.mediaRatio === "custom";
  const shaped = Boolean(ratioH) && !natural;
  const { cols, rows } = many ? { cols: 3, rows: Math.ceil(items.length / 3) } : mediaGridShape(items.length, appearance.mediaLayout ?? "grid");
  const widthPercent = Math.min(100, Math.max(30, appearance.mediaWidth ?? 100));
  const innerWidth = (appearance.postWidth - appearance.padding * 2) * (widthPercent / 100);
  // In a fixed-size post the photos may never push the card past its proportions: they get at most the shape's height and shrink to the space that is left.
  const maxHeight = shaped ? Math.round(innerWidth * (rows * ratioH) / (cols * ratioW)) : custom ? appearance.imageHeight : undefined;
  const areaRatio = shaped ? `${cols * ratioW} / ${rows * ratioH}` : undefined;
  const classes = [
    "media-grid",
    many ? "media-grid-many" : `media-grid-${items.length} layout-${appearance.mediaLayout ?? "grid"}`,
    natural ? "is-natural" : "",
    shaped ? "has-media-ratio" : "",
    custom ? "has-media-custom" : "",
    cardFixed ? "in-fixed-card" : "",
    cardFixed && many && items.length > 6 ? "cols-4" : "",
  ].filter(Boolean).join(" ");
  return (
    <div className={classes} style={{ "--media-height": `${appearance.imageHeight}px`, "--media-radius": `${appearance.imageRadius}px`, "--media-width": `${widthPercent}%`, "--media-ratio": areaRatio, "--media-cell-ratio": shaped ? `${ratioW} / ${ratioH}` : undefined, "--media-max-height": maxHeight ? `${maxHeight}px` : undefined } as CSSProperties}>
      {items.map((item) => <MediaCell key={item.id} item={item} onChange={onChange} onTap={onTap} />)}
    </div>
  );
}

function AuthorLine({ name, handle, verified, badgeColor, time, avatar, avatarSize, compact = false, handleBelow = true, more = true, onClick }: {
  name: string; handle: string; verified: boolean; badgeColor: string; time?: string; avatar?: string; avatarSize: number; compact?: boolean; handleBelow?: boolean; more?: boolean; onClick?: () => void;
}) {
  return (
    <div className="author-line" onClick={onClick}>
      <Avatar src={avatar} name={name} size={compact ? 32 : avatarSize} />
      <div className={`author-copy ${handleBelow ? "is-stacked" : ""}`}>
        <div className="author-name-row">
          <span className="author-name">{name || "Display name"}</span>
          {verified && <VerifiedBadge color={badgeColor} />}
          {!handleBelow && <span className="author-handle">@{handle.replace(/^@/, "") || "username"}</span>}
          {time && <><span className="post-dot">·</span><span className="author-handle">{time}</span></>}
        </div>
        {handleBelow && <span className="author-handle">@{handle.replace(/^@/, "") || "username"}</span>}
      </div>
      {more && <MoreHorizontal className="more-icon" aria-hidden="true" />}
    </div>
  );
}

function Poll({ project }: { project: TweetProject }) {
  const { appearance, poll } = project;
  return (
    <div className="poll-block">
      {poll.options.map((option, index) => (
        <div className="poll-option" key={`${option.text}-${index}`}>
          <div className="poll-option-fill" style={{ width: `${Math.max(0, Math.min(option.percent, 100))}%`, background: appearance.accentColor }} />
          <span>{option.text || `Option ${index + 1}`}</span>
          <strong>{option.percent}%</strong>
        </div>
      ))}
      <div className="poll-footnote">{compactNumber(poll.votes, project.engagement.numberFormat)} votes · {poll.duration}</div>
    </div>
  );
}

function QuotedPost({ project }: { project: TweetProject }) {
  return (
    <div className="quoted-post">
      <div className="quote-author">
        <Avatar name={project.quote.name} size={22} />
        <strong>{project.quote.name || "Display name"}</strong>
        {project.quote.verified && <VerifiedBadge color={project.appearance.badgeColor} />}
        <span>@{project.quote.handle.replace(/^@/, "") || "username"}</span>
      </div>
      <div className="quoted-copy">{textWithLinks(project.quote.text, project.appearance.accentColor)}</div>
    </div>
  );
}

const metricDetails: Record<MetricKey, { label: string; Icon: typeof MessageCircle }> = {
  replies: { label: "Replies", Icon: MessageCircle },
  reposts: { label: "Reposts", Icon: Repeat2 },
  likes: { label: "Likes", Icon: Heart },
  views: { label: "Views", Icon: BarChart3 },
  bookmarks: { label: "Bookmarks", Icon: Bookmark },
};

function Metrics({ project }: { project: TweetProject }) {
  const shown: MetricKey[] = (["replies", "reposts", "likes", "bookmarks"] as MetricKey[]).filter((key) => project.engagement.visible[key]);
  return (
    <div className="tweet-metrics">
      {shown.map((key) => {
        const { Icon, label } = metricDetails[key];
        return <div className={`metric metric-${key}`} key={key}><Icon aria-hidden="true" /><span>{compactNumber(project.engagement[key], project.engagement.numberFormat)}</span><span className="sr-only">{label}</span></div>;
      })}
      <div className="metric metric-share" aria-label="Share"><Share aria-hidden="true" /></div>
    </div>
  );
}

type CardChange = Partial<Pick<TweetProject["appearance"], "cardX" | "cardY" | "cardScale" | "cardRotate">>;
type Guides = { x?: "center" | "edge"; xSide?: -1 | 1; y?: "center" | "edge"; ySide?: -1 | 1; cx: number; cy: number; angle?: number; snappedAngle?: boolean; scale?: number };
const angleOf = (points: Point[]) => points.length > 1 ? (Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x) * 180) / Math.PI : 0;
const turn = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;
type Interactions = { onChangeMedia?: ChangeMedia; onEditMedia?: () => void; onEditText?: () => void; onEditProfile?: () => void };

function SinglePost({ project, threadText, onChangeMedia, onEditMedia, onEditText, onEditProfile }: { project: TweetProject; threadText?: string } & Interactions) {
  const { appearance, profile, content, postType, metadata } = project;
  const [ratioWidth, ratioHeight] = (appearance.ratio ?? "auto").split(":").map(Number);
  const cardMinHeight = ratioHeight && !appearance.centerCard && threadText === undefined && postType !== "thread" ? Math.round((appearance.postWidth * ratioHeight) / ratioWidth) : undefined;
  const bodyText = threadText ?? content.text;
  const authorInMiddle = content.authorPosition === "middle" && threadText === undefined;
  const author = <AuthorLine name={profile.name} handle={profile.handle} verified={profile.verified} badgeColor={appearance.badgeColor || profile.badgeColor} avatar={profile.avatar} avatarSize={appearance.avatarSize} handleBelow={profile.handleBelow} more={!appearance.hideFooter} onClick={onEditProfile} />;
  return (
    <article className={`tweet-card ${cardMinHeight ? "has-ratio" : ""}`} style={{
      minHeight: cardMinHeight,
      "--card-bg": appearance.background,
      "--card-text": appearance.textColor,
      "--card-muted": appearance.secondaryColor,
      "--card-border": appearance.borderColor,
      "--card-accent": appearance.accentColor,
      "--card-badge": appearance.badgeColor || profile.badgeColor,
      "--card-padding": `${appearance.padding}px`,
      "--avatar-size": `${appearance.avatarSize}px`,
      "--card-gap": `${appearance.gap}px`,
      "--border-width": `${appearance.borderWidth}px`,
      "--radius": `${appearance.radius}px`,
      "--font-size": `${appearance.fontSize}px`,
      "--font-weight": appearance.fontWeight,
      "--line-height": appearance.lineHeight,
      "--letter-spacing": `${appearance.letterSpacing}px`,
      "--tweet-shadow": `0 ${Math.round(appearance.shadow / 2)}px ${appearance.shadow * 2}px rgba(12, 25, 35, ${Math.min(appearance.shadow / 180, 0.18)})`,
      "--tweet-font": appearance.fontFamily === "serif" ? "Georgia, 'Times New Roman', serif" : appearance.fontFamily === "mono" ? "'SFMono-Regular', Consolas, monospace" : appearance.fontFamily === "georgia" ? "Georgia, serif" : "Arial, Helvetica, sans-serif",
    } as CSSProperties}>
      {postType === "reply" && !threadText && <div className="reply-context">Replying to <span>@{project.replyContext.replace(/^@/, "") || "username"}</span></div>}
      {!authorInMiddle && author}
      {bodyText && <div className="tweet-copy" style={{ textAlign: content.align }} onClick={threadText === undefined ? onEditText : undefined}>{textWithLinks(bodyText, appearance.accentColor)}</div>}
      {postType === "quote" && !threadText && <QuotedPost project={project} />}
      {postType === "poll" && !threadText && <Poll project={project} />}
      {!threadText && <MediaGrid media={project.media} appearance={appearance} cardFixed={Boolean(cardMinHeight)} onChange={onChangeMedia} onTap={onEditMedia} />}
      {authorInMiddle && <div className="author-middle">{author}</div>}
      {threadText === undefined && content.footerText && <div className="tweet-copy" style={{ textAlign: content.align, fontSize: content.footerSize ? `${content.footerSize}px` : undefined }}>{textWithLinks(content.footerText, appearance.accentColor)}</div>}
      {!appearance.hideFooter && <>
      <div className="tweet-timestamp">
        {[metadata.showTime && metadata.time, metadata.showDate && metadata.date, metadata.showSource && metadata.source, metadata.showLocation && metadata.location]
          .filter(Boolean).map((item, index) => <span key={`${item}-${index}`}>{index > 0 && <span className="post-dot">·</span>}{item}</span>)}
        {project.engagement.show !== false && project.engagement.visible.views && <span className="views-inline"><b>{compactNumber(project.engagement.views, project.engagement.numberFormat)}</b> Views</span>}
      </div>
      {project.engagement.show !== false && <>
      <div className="tweet-divider" />
      <Metrics project={project} />
      </>}
      </>}
    </article>
  );
}

export default function TweetArtwork({ project, className = "", onChangeCard, onChangeMedia, onEditMedia, onEditText, onEditProfile }: { project: TweetProject; className?: string; onChangeCard?: (changes: CardChange) => void } & Interactions) {
  const { appearance } = project;
  const boardRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const origin = useRef<{ center: Point; distance: number; angle: number; x: number; y: number; scale: number; rotate: number } | null>(null);
  const dragged = useRef(false);
  const snapKey = useRef("");
  const [guides, setGuides] = useState<Guides | null>(null);
  const latest = useRef(appearance);
  useEffect(() => { latest.current = appearance; });

  useEffect(() => {
    const board = boardRef.current;
    if (!board || !onChangeCard) return;
    // Stops iOS Safari from zooming the whole page while the card is pinched.
    const block = (event: Event) => event.preventDefault();
    board.addEventListener("gesturestart", block);
    return () => board.removeEventListener("gesturestart", block);
  }, [onChangeCard]);

  const rebase = () => {
    const points = [...pointers.current.values()];
    const now = latest.current;
    origin.current = points.length ? { center: middle(points), distance: spread(points), angle: angleOf(points), x: now.cardX ?? 0, y: now.cardY ?? 0, scale: now.cardScale ?? 100, rotate: now.cardRotate ?? 0 } : null;
  };
  // Dragging the background or the card moves it, two fingers resize and turn it. It sticks to the centre, the edges, 100% and 45-degree steps, with guide lines like a photo editor. Photos keep their own gestures.
  const boardDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!onChangeCard || (onChangeMedia && (event.target as Element).closest(".media-cell"))) return;
    if (!pointers.current.size) dragged.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    rebase();
  };
  const boardMove = (event: PointerEvent<HTMLDivElement>) => {
    const from = origin.current;
    if (!onChangeCard || !from || !pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...pointers.current.values()];
    const center = middle(points);
    const pinching = points.length > 1;
    const factor = from.distance && pinching ? spread(points) / from.distance : 1;
    const twist = pinching ? turn(angleOf(points) - from.angle) : 0;
    const dx = center.x - from.center.x;
    const dy = center.y - from.center.y;
    if (!dragged.current && Math.hypot(dx, dy) < 6 && Math.abs(factor - 1) < 0.03 && Math.abs(twist) < 3) return;
    dragged.current = true;
    const board = event.currentTarget;
    const shown = board.offsetWidth ? board.getBoundingClientRect().width / board.offsetWidth : 1;
    let x = clamp(from.x + dx / shown, -1200, 1200);
    let y = clamp(from.y + dy / shown, -2400, 2400);
    let scale = clamp(from.scale * factor, 30, 200);
    let rotate = turn(from.rotate + twist);
    const next: Guides = { cx: 0, cy: 0 };
    if (pinching) {
      if (Math.abs(scale - 100) < 3) scale = 100;
      const step = Math.round(rotate / 45) * 45;
      if (Math.abs(rotate - step) < 4) { rotate = step; next.snappedAngle = true; }
      next.angle = Math.round(rotate);
      next.scale = Math.round(scale);
    }
    const stack = board.querySelector<HTMLElement>(".tweet-stack");
    if (stack) {
      const radians = (rotate * Math.PI) / 180;
      const w = (stack.offsetWidth * scale) / 100;
      const h = (stack.offsetHeight * scale) / 100;
      const boxW = Math.abs(w * Math.cos(radians)) + Math.abs(h * Math.sin(radians));
      const boxH = Math.abs(w * Math.sin(radians)) + Math.abs(h * Math.cos(radians));
      const reach = 9 / shown;
      const snapAxis = (value: number, room: number): { value: number; kind?: "center" | "edge"; side?: -1 | 1 } => {
        if (Math.abs(value) < reach) return { value: 0, kind: "center" };
        if (room > 0) for (const side of [-1, 1] as const) if (Math.abs(value - side * room) < reach) return { value: side * room, kind: "edge", side };
        return { value };
      };
      const sx = snapAxis(x, (board.offsetWidth - boxW) / 2);
      const sy = snapAxis(y, (board.offsetHeight - boxH) / 2);
      x = sx.value; y = sy.value;
      next.x = sx.kind; next.xSide = sx.side; next.y = sy.kind; next.ySide = sy.side;
    }
    next.cx = x; next.cy = y;
    const key = JSON.stringify([next.x, next.xSide, next.y, next.ySide, next.snappedAngle, next.scale === 100]);
    if (key !== snapKey.current) {
      snapKey.current = key;
      if (next.x || next.y || next.snappedAngle || next.scale === 100) { try { navigator.vibrate?.(8); } catch { /* not supported */ } }
    }
    setGuides(next);
    onChangeCard({ cardX: Math.round(x), cardY: Math.round(y), cardScale: Math.round(scale), cardRotate: Math.round(rotate) });
  };
  const boardUp = (event: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    rebase();
    if (!pointers.current.size) { setGuides(null); snapKey.current = ""; }
  };
  const cardX = appearance.cardX ?? 0;
  const cardY = appearance.cardY ?? 0;
  const cardScale = (appearance.cardScale ?? 100) / 100;
  const cardRotate = appearance.cardRotate ?? 0;
  const cardMoved = cardX !== 0 || cardY !== 0 || cardScale !== 1 || cardRotate !== 0;
  const backgroundStyle: CSSProperties = appearance.stageType === "gradient"
    ? { background: appearance.stageGradient }
    : appearance.stageType === "image" && appearance.stageImage
      ? { backgroundImage: `url("${appearance.stageImage}")`, backgroundPosition: appearance.stagePosition, backgroundSize: "cover" }
      : { background: appearance.stageColor };
  // "Fit card to content": the background keeps the chosen Post size, the card only takes the room it needs and sits in the middle.
  const [stageW, stageH] = (appearance.ratio ?? "auto").split(":").map(Number);
  const stageMinHeight = appearance.centerCard && stageH && project.postType !== "thread" ? Math.round((appearance.postWidth * stageH) / stageW) + 72 : undefined;
  return (
    <div ref={boardRef} className={`tweet-artboard ${appearance.plain ? "is-plain" : ""} ${onChangeCard ? "is-movable" : ""} ${className}`} onPointerDown={boardDown} onPointerMove={boardMove} onPointerUp={boardUp} onPointerCancel={boardUp} onDragStart={(event) => { if (onChangeCard) event.preventDefault(); }} onClickCapture={(event) => { if (dragged.current) { event.stopPropagation(); event.preventDefault(); dragged.current = false; } }} style={{ "--artboard-width": `${appearance.postWidth + 80}px`, "--stage-opacity": appearance.stageOpacity / 100, minHeight: stageMinHeight } as CSSProperties}>
      <div className="artboard-background" style={appearance.plain ? { background: appearance.background } : backgroundStyle} />
      {guides && (
        <div className="snap-layer" aria-hidden="true">
          {guides.x && <span className={`snap-line snap-v ${guides.x === "center" ? "" : `is-edge ${guides.xSide === 1 ? "to-right" : "to-left"}`}`} />}
          {guides.y && <span className={`snap-line snap-h ${guides.y === "center" ? "" : `is-edge ${guides.ySide === 1 ? "to-bottom" : "to-top"}`}`} />}
          {guides.snappedAngle && <span className="snap-line snap-angle" style={{ left: `calc(50% + ${guides.cx}px)`, top: `calc(50% + ${guides.cy}px)`, transform: `translate(-50%, -50%) rotate(${guides.angle}deg)` }} />}
          {guides.angle !== undefined && <span className="snap-badge">{guides.angle}° · {guides.scale}%</span>}
        </div>
      )}
      {appearance.watermark && <img className={`watermark ${appearance.watermarkCorner}`} src={appearance.watermark} alt="" />}
      <div className="tweet-stack" style={cardMoved ? { transform: `translate(${cardX}px, ${cardY}px) rotate(${cardRotate}deg) scale(${cardScale})` } : undefined}>
        <SinglePost project={project} onChangeMedia={onChangeMedia} onEditMedia={onEditMedia} onEditText={onEditText} onEditProfile={onEditProfile} />
        {project.postType === "thread" && project.threadPosts.map((text, index) => (
          <div className="thread-followup" key={`thread-${index}`}>
            <div className="thread-connector" />
            <SinglePost project={project} threadText={text} />
          </div>
        ))}
      </div>
    </div>
  );
}
