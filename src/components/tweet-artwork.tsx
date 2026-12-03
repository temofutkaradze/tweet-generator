/* eslint @next/next/no-img-element: off -- The post renderer keeps uploaded image bytes intact for export. */
import { BarChart3, Bookmark, Heart, MessageCircle, MoreHorizontal, Repeat2, Share } from "lucide-react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";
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

type MoveMedia = (id: string, position: string) => void;

function toPercent(position: string): [number, number] {
  const named: Record<string, [number, number]> = { center: [50, 50], top: [50, 0], bottom: [50, 100], left: [0, 50], right: [100, 50] };
  if (named[position]) return named[position];
  const [x, y] = position.split(" ").map((part) => Number.parseFloat(part));
  return [Number.isFinite(x) ? x : 50, Number.isFinite(y) ? y : 50];
}

function startDrag(event: PointerEvent<HTMLDivElement>, item: MediaItem, onMove: MoveMedia) {
  const cell = event.currentTarget;
  const rect = cell.getBoundingClientRect();
  const [startX, startY] = toPercent(item.position);
  const { clientX, clientY, pointerId } = event;
  const clamp = (value: number) => Math.round(Math.max(0, Math.min(100, value)));
  cell.setPointerCapture(pointerId);
  const move = (next: globalThis.PointerEvent) => onMove(item.id, `${clamp(startX - ((next.clientX - clientX) / rect.width) * 100)}% ${clamp(startY - ((next.clientY - clientY) / rect.height) * 100)}%`);
  const stop = () => {
    cell.removeEventListener("pointermove", move);
    cell.removeEventListener("pointerup", stop);
    cell.removeEventListener("pointercancel", stop);
  };
  cell.addEventListener("pointermove", move);
  cell.addEventListener("pointerup", stop);
  cell.addEventListener("pointercancel", stop);
}

function MediaGrid({ media, appearance, onMove }: { media: MediaItem[]; appearance: TweetProject["appearance"]; onMove?: MoveMedia }) {
  if (!media.length) return null;
  const items = media.slice(0, 4);
  return (
    <div className={`media-grid media-grid-${items.length} layout-${appearance.mediaLayout ?? "grid"} ${appearance.mediaNatural && items.length === 1 ? "is-natural" : ""}`} style={{ "--media-height": `${appearance.imageHeight}px`, "--media-radius": `${appearance.imageRadius}px` } as CSSProperties}>
      {items.map((item) => (
        <div className={`media-cell ${onMove ? "is-draggable" : ""}`} key={item.id} onPointerDown={onMove ? (event) => startDrag(event, item, onMove) : undefined}>
          <img
            src={item.src}
            alt="Post attachment"
            draggable={false}
            decoding="sync"
            style={{ objectFit: item.fit, objectPosition: item.position, transformOrigin: item.position, transform: item.zoom === 1 ? undefined : `scale(${item.zoom})` }}
          />
        </div>
      ))}
    </div>
  );
}

function AuthorLine({ name, handle, verified, badgeColor, time, avatar, avatarSize, compact = false, handleBelow = true, more = true }: {
  name: string; handle: string; verified: boolean; badgeColor: string; time?: string; avatar?: string; avatarSize: number; compact?: boolean; handleBelow?: boolean; more?: boolean;
}) {
  return (
    <div className="author-line">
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

type Interactions = { onMoveMedia?: MoveMedia; onEditText?: () => void };

function SinglePost({ project, threadText, onMoveMedia, onEditText }: { project: TweetProject; threadText?: string } & Interactions) {
  const { appearance, profile, content, postType, metadata } = project;
  const bodyText = threadText ?? content.text;
  const authorInMiddle = content.authorPosition === "middle" && threadText === undefined;
  const author = <AuthorLine name={profile.name} handle={profile.handle} verified={profile.verified} badgeColor={appearance.badgeColor || profile.badgeColor} avatar={profile.avatar} avatarSize={appearance.avatarSize} handleBelow={profile.handleBelow} more={!appearance.hideFooter} />;
  return (
    <article className="tweet-card" style={{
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
      {!threadText && <MediaGrid media={project.media} appearance={appearance} onMove={onMoveMedia} />}
      {authorInMiddle && <div className="author-middle">{author}</div>}
      {threadText === undefined && content.footerText && <div className="tweet-copy" style={{ textAlign: content.align }}>{textWithLinks(content.footerText, appearance.accentColor)}</div>}
      {!appearance.hideFooter && <>
      <div className="tweet-timestamp">
        {[metadata.showTime && metadata.time, metadata.showDate && metadata.date, metadata.showSource && metadata.source, metadata.showLocation && metadata.location]
          .filter(Boolean).map((item, index) => <span key={`${item}-${index}`}>{index > 0 && <span className="post-dot">·</span>}{item}</span>)}
        {project.engagement.visible.views && <span className="views-inline"><b>{compactNumber(project.engagement.views, project.engagement.numberFormat)}</b> Views</span>}
      </div>
      <div className="tweet-divider" />
      <Metrics project={project} />
      </>}
    </article>
  );
}

export default function TweetArtwork({ project, className = "", onMoveMedia, onEditText }: { project: TweetProject; className?: string } & Interactions) {
  const { appearance } = project;
  const [ratioWidth, ratioHeight] = (appearance.ratio ?? "auto").split(":").map(Number);
  const minHeight = ratioHeight ? Math.round(((appearance.postWidth + 80) * ratioHeight) / ratioWidth) : undefined;
  const backgroundStyle: CSSProperties = appearance.stageType === "gradient"
    ? { background: appearance.stageGradient }
    : appearance.stageType === "image" && appearance.stageImage
      ? { backgroundImage: `url("${appearance.stageImage}")`, backgroundPosition: appearance.stagePosition, backgroundSize: "cover" }
      : { background: appearance.stageColor };
  return (
    <div className={`tweet-artboard ${className}`} style={{ "--artboard-width": `${appearance.postWidth + 80}px`, "--stage-opacity": appearance.stageOpacity / 100, minHeight } as CSSProperties}>
      <div className="artboard-background" style={backgroundStyle} />
      {appearance.watermark && <img className={`watermark ${appearance.watermarkCorner}`} src={appearance.watermark} alt="" />}
      <div className="tweet-stack">
        <SinglePost project={project} onMoveMedia={onMoveMedia} onEditText={onEditText} />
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
