/* eslint @next/next/no-img-element: off -- Local uploads are rendered at their original resolution for export. */
"use client";

import { createContext, useContext, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, ImagePlus, Plus, Trash2, Upload, X, RotateCcw } from "lucide-react";
import { saveBrand } from "@/lib/brand";
import { createId, type MediaItem, type MetricKey, type TweetProject, DEFAULT_PROJECT } from "@/lib/model";

export type ToolId = "text" | "photo" | "profile" | "stats" | "style";

type UpdateProject = (update: (current: TweetProject) => TweetProject) => void;

const MAX_IMAGE_SIDE = 2048;
const MAX_MEDIA = 12;

async function fileToDataUrl(file: File): Promise<string> {
  const original = await readAsDataUrl(file);
  if (file.type === "image/gif") return original;
  const image = new Image();
  image.src = original;
  try { await image.decode(); }
  catch { throw new Error("This image could not be opened. Try a JPG or PNG."); }
  const scale = MAX_IMAGE_SIDE / Math.max(image.naturalWidth, image.naturalHeight);
  if (scale >= 1) return original;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  const context = canvas.getContext("2d");
  if (!context) return original;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(file.type === "image/jpeg" ? "image/jpeg" : "image/png", 0.9);
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("This image could not be read."));
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("This image could not be read."));
    reader.readAsDataURL(file);
  });
}

function Label({ children, hint }: { children: ReactNode; hint?: string }) {
  return <span className="field-label">{children}{hint && <span className="field-hint">{hint}</span>}</span>;
}

function Field({ label, hint, children, className = "" }: { label: ReactNode; hint?: string; children: ReactNode; className?: string }) {
  return <label className={`field ${className}`}><Label hint={hint}>{label}</Label>{children}</label>;
}

function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`text-input ${props.className ?? ""}`} />;
}

function NumberInput({ value, onChange, min = 0, max, suffix }: { value: number; onChange: (value: number) => void; min?: number; max?: number; suffix?: string }) {
  return <div className="input-with-suffix"><input type="number" className="text-input" min={min} max={max} value={value} onChange={(event) => onChange(Number(event.target.value) || 0)} />{suffix && <span>{suffix}</span>}</div>;
}

function RangeField({ label, value, min, max, step = 1, suffix = "", onChange }: { label: string; value: number; min: number; max: number; step?: number; suffix?: string; onChange: (value: number) => void }) {
  return <label className="range-field"><span className="range-label"><span>{label}</span><strong>{value}{suffix}</strong></span><input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} /></label>;
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <Field label={label} className="color-field"><div className="color-input-wrap"><input type="color" value={value.startsWith("#") && /^#[\da-f]{6}$/i.test(value) ? value : "#1d9bf0"} onChange={(event) => onChange(event.target.value)} aria-label={`${label} color`} /><input className="text-input" value={value} onChange={(event) => onChange(event.target.value)} /></div></Field>;
}

const BACKGROUND_SWATCHES = ["#f1f5f9", "#ffffff", "#0b0d10", "#1d3557", "#f7f4ef", "#dfe8dc", "#f6dfe3", "#dbeafe", "#ffe9b8", "#e9defa"];

const PhoneContext = createContext(false);

function Section({ group, title, description, defaultOpen = false, onReset, children }: { group: ToolId; title: string; description: string; defaultOpen?: boolean; onReset?: () => void; children: ReactNode }) {
  const phone = useContext(PhoneContext);
  // Opening one section closes the others of its group. On a laptop only the main text section starts open, so the panel stays short.
  const startsOpen = phone ? defaultOpen : defaultOpen && group === "text";
  return (
    <details className="editor-section" data-group={group} name={`section-${group}`} open={startsOpen}>
      <summary><span className="section-name">{title}<span>{description}</span></span><span className="section-chevron" /></summary>
      <div className="section-content">{children}{onReset && <button type="button" className="text-button reset-section" onClick={onReset}><RotateCcw size={13} /> Reset to original</button>}</div>
    </details>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return <label className="toggle-row"><span>{label}</span><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /><span className="toggle-switch" /></label>;
}

function MetricField({ label, metric, project, update }: { label: string; metric: MetricKey; project: TweetProject; update: UpdateProject }) {
  return (
    <div className="metric-editor-row">
      <label className="metric-editor-label"><input type="checkbox" checked={project.engagement.visible[metric]} onChange={(event) => update((current) => ({ ...current, engagement: { ...current.engagement, visible: { ...current.engagement.visible, [metric]: event.target.checked } } }))} /><span>{label}</span></label>
      <input type="number" min={0} className="text-input metric-count" value={project.engagement[metric]} onChange={(event) => update((current) => ({ ...current, engagement: { ...current.engagement, [metric]: Number(event.target.value) || 0 } }))} aria-label={`${label} count`} />
    </div>
  );
}

export default function EditorSidebar({ project, activeTool, isPhone = false, onProjectChange, onReset }: { project: TweetProject; activeTool: ToolId | null; isPhone?: boolean; onProjectChange: UpdateProject; onReset: () => void }) {
  const avatarInput = useRef<HTMLInputElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);
  const replaceMediaInput = useRef<HTMLInputElement>(null);
  const backgroundInput = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const [brandMessage, setBrandMessage] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<string | null>(null);
  const { profile, appearance, engagement, metadata } = project;

  const updateProfile = (field: keyof TweetProject["profile"], value: string | boolean) => onProjectChange((current) => ({ ...current, profile: { ...current.profile, [field]: value }, ...(field === "badgeColor" ? { appearance: { ...current.appearance, badgeColor: value as string } } : {}) }));
  const updateAppearance = (field: keyof TweetProject["appearance"], value: string | number) => onProjectChange((current) => ({ ...current, appearance: { ...current.appearance, [field]: value }, ...(field === "badgeColor" ? { profile: { ...current.profile, badgeColor: value as string } } : {}) }));
  const updateMetadata = (field: keyof TweetProject["metadata"], value: string | boolean) => onProjectChange((current) => ({ ...current, metadata: { ...current.metadata, [field]: value } }));

  const handleSingleImage = async (event: ChangeEvent<HTMLInputElement>, apply: (src: string) => void) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) {
      setMediaError("Choose a PNG, JPG, WebP, or GIF image.");
      return;
    }
    try { apply(await fileToDataUrl(file)); setMediaError(""); }
    catch (error) { setMediaError(error instanceof Error ? error.message : "Image upload failed."); }
  };

  const addMedia = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    const accepted = files.filter((file) => ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type));
    if (accepted.length !== files.length) setMediaError("Some files were skipped. Choose PNG, JPG, WebP, or GIF images.");
    if (project.media.filter((item) => item.id !== "sample-landscape").length + accepted.length > MAX_MEDIA) {
      setMediaError(`A post can include up to ${MAX_MEDIA} images.`);
      return;
    }
    setUploading(true);
    try {
      const newItems = await Promise.all(accepted.map(async (file): Promise<MediaItem> => ({ id: createId("media"), src: await fileToDataUrl(file), fit: "cover", position: "center", zoom: 1 })));
      onProjectChange((current) => ({ ...current, media: [...current.media.filter((item) => item.id !== "sample-landscape"), ...newItems].slice(0, MAX_MEDIA) }));
      if (accepted.length === files.length) setMediaError("");
    } catch (error) { setMediaError(error instanceof Error ? error.message : "Image upload failed."); }
    finally { setUploading(false); }
  };

  type AppearanceKey = keyof TweetProject["appearance"];
  const original = DEFAULT_PROJECT;
  const resetAppearance = (keys: AppearanceKey[], extra?: (current: TweetProject) => Partial<TweetProject>) => onProjectChange((current) => ({
    ...current,
    ...(extra?.(current) ?? {}),
    appearance: { ...current.appearance, ...Object.fromEntries(keys.map((key) => [key, original.appearance[key]])) },
  }));

  const moveMedia = (index: number, direction: -1 | 1) => onProjectChange((current) => {
    const media = [...current.media];
    const target = index + direction;
    if (target < 0 || target >= media.length) return current;
    [media[index], media[target]] = [media[target], media[index]];
    return { ...current, media };
  });

  return (
    <PhoneContext.Provider value={isPhone}>
    <aside className="editor-sidebar" data-active={activeTool ?? undefined}>
      <div className="sidebar-scroll">
        <Section group="style" title="Size and format" description="Shape of the image" defaultOpen onReset={() => resetAppearance(["format", "ratio", "centerCard", "hideFooter", "plain", "postWidth"])}>
          <div className="field-grid">
            <Field label="Post format"><select className="select-input" value={appearance.format} onChange={(event) => {
              const format = event.target.value as TweetProject["appearance"]["format"];
              onProjectChange((current) => ({ ...current, appearance: { ...current.appearance, format, postWidth: format === "phone" ? 420 : 620 } }));
            }}><option value="phone">Phone (default)</option><option value="desktop">Laptop</option></select></Field>
            <Field label="Post size"><select className="select-input" value={appearance.ratio ?? "auto"} onChange={(event) => updateAppearance("ratio", event.target.value)}><option value="auto">Automatic</option><option value="4:5">Portrait 4:5</option><option value="1:1">Square 1:1</option><option value="9:16">Story 9:16</option></select></Field>
          </div>
          {(appearance.ratio ?? "auto") !== "auto" && <><Toggle label="Fit card to its content" checked={Boolean(appearance.centerCard)} onChange={(centerCard) => onProjectChange((current) => ({ ...current, appearance: { ...current.appearance, centerCard } }))} /><span className="field-hint">The background keeps the Post size. The card takes only the room it needs and sits in the middle, so no empty space is left inside it.</span></>}
          <Toggle label="No card and no background" checked={Boolean(appearance.plain)} onChange={(plain) => onProjectChange((current) => ({ ...current, appearance: { ...current.appearance, plain } }))} />
          <Toggle label="Clean style (hide date, counts, buttons)" checked={Boolean(appearance.hideFooter)} onChange={(hideFooter) => onProjectChange((current) => ({ ...current, appearance: { ...current.appearance, hideFooter } }))} />
        </Section>
        <Section group="profile" title="Profile" description="Who’s posting" defaultOpen onReset={() => { onProjectChange((current) => ({ ...current, profile: { ...original.profile } })); resetAppearance(["badgeColor"]); }}>
          <div className="avatar-upload-row">
            <div className="avatar-preview">{profile.avatar ? <img src={profile.avatar} alt="Profile" /> : <span>{profile.name.split(/\s+/).filter(Boolean).map((word) => word[0]).join("").slice(0, 2).toUpperCase() || "A"}</span>}</div>
            <div className="avatar-upload-copy"><strong>Profile photo</strong><span>Square image, at least 96px</span><button className="text-button" type="button" onClick={() => avatarInput.current?.click()}><Upload size={13} />{profile.avatar ? "Change image" : "Upload image"}</button><input ref={avatarInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => void handleSingleImage(event, (avatar) => updateProfile("avatar", avatar))} /></div>
            {profile.avatar && <button type="button" className="icon-button subtle" aria-label="Remove profile photo" title="Remove photo" onClick={() => updateProfile("avatar", "")}><X size={15} /></button>}
          </div>
          <Field label="Display name"><TextInput value={profile.name} maxLength={64} placeholder="Display name" onChange={(event) => updateProfile("name", event.target.value)} /></Field>
          <Field label="Username" hint="@"><TextInput value={profile.handle} maxLength={30} placeholder="yourname" onChange={(event) => updateProfile("handle", event.target.value.replace(/^@/, ""))} /></Field>
          <Toggle label="Username under the name" checked={profile.handleBelow} onChange={(below) => updateProfile("handleBelow", below)} />
          <div className="setting-inline"><Toggle label="Verified badge" checked={profile.verified} onChange={(verified) => updateProfile("verified", verified)} /><input type="color" className="inline-color" value={profile.badgeColor} aria-label="Verification badge color" onChange={(event) => updateProfile("badgeColor", event.target.value)} /></div>
        </Section>

        <Section group="profile" title="My brand" description="Reuse your name, photo and logo" onReset={() => resetAppearance(["watermark", "watermarkCorner"])}>
          <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => void handleSingleImage(event, (logo) => updateAppearance("watermark", logo))} />
          <button type="button" className="outline-button full-button" onClick={() => logoInput.current?.click()}><ImagePlus size={15} /> {appearance.watermark ? "Change corner logo" : "Add corner logo"}</button>
          {appearance.watermark && <><Field label="Logo corner"><select className="select-input" value={appearance.watermarkCorner} onChange={(event) => updateAppearance("watermarkCorner", event.target.value)}><option value="top-left">Top left</option><option value="top-right">Top right</option><option value="bottom-left">Bottom left</option><option value="bottom-right">Bottom right</option></select></Field><button type="button" className="text-button danger-text" onClick={() => updateAppearance("watermark", "")}><X size={13} /> Remove logo</button></>}
          <button type="button" className="outline-button full-button" onClick={() => setBrandMessage(saveBrand(project) ? "Saved. Reset now starts with your profile and logo." : "Could not save. Try smaller images.")}>Save as my profile</button>
          {mediaError && <div className="inline-error" role="alert">{mediaError}</div>}
          {brandMessage && <span className="field-hint" role="status">{brandMessage}</span>}
        </Section>

        <Section group="text" title="Post content" description="Text and format" defaultOpen onReset={() => onProjectChange((current) => ({ ...current, postType: original.postType, replyContext: original.replyContext, content: { ...original.content }, quote: { ...original.quote }, threadPosts: [...original.threadPosts], poll: JSON.parse(JSON.stringify(original.poll)), appearance: { ...current.appearance, fontSize: original.appearance.fontSize } }))}>
          <Field label="Post text" hint={`${project.content.text.length} characters`}><textarea id="post-text" className="text-area" value={project.content.text} rows={7} placeholder="What’s happening?" onChange={(event) => onProjectChange((current) => ({ ...current, content: { ...current.content, text: event.target.value } }))} /></Field>
          <div className="size-stepper" role="group" aria-label="Text size">
            <span>Text size</span>
            <button type="button" aria-label="Smaller text" disabled={appearance.fontSize <= 12} onClick={() => updateAppearance("fontSize", Math.max(12, appearance.fontSize - 1))}>A<small>−</small></button>
            <output>{appearance.fontSize} px</output>
            <button type="button" aria-label="Larger text" disabled={appearance.fontSize >= 40} onClick={() => updateAppearance("fontSize", Math.min(40, appearance.fontSize + 1))}>A<small>+</small></button>
          </div>
          <Field label="Post type"><select className="select-input" value={project.postType} onChange={(event) => onProjectChange((current) => ({ ...current, postType: event.target.value as TweetProject["postType"] }))}><option value="post">Standard post</option><option value="reply">Reply</option><option value="quote">Quote post</option><option value="thread">Thread</option><option value="poll">Poll</option></select></Field>
          {project.postType === "reply" && <Field label="Replying to"><TextInput value={project.replyContext} onChange={(event) => onProjectChange((current) => ({ ...current, replyContext: event.target.value }))} placeholder="username" /></Field>}
          <Field label="Author position"><select className="select-input" value={project.content.authorPosition ?? "top"} onChange={(event) => onProjectChange((current) => ({ ...current, content: { ...current.content, authorPosition: event.target.value as TweetProject["content"]["authorPosition"] } }))}><option value="top">Above the text (default)</option><option value="middle">Below the text and images</option></select></Field>
          <Field label="Text at the bottom" hint="optional"><textarea className="text-area compact-area" rows={3} value={project.content.footerText ?? ""} placeholder="e.g. Who did it better?" onChange={(event) => onProjectChange((current) => ({ ...current, content: { ...current.content, footerText: event.target.value } }))} /></Field>
          <div className="size-stepper" role="group" aria-label="Bottom text size">
            <span>Bottom text size</span>
            <button type="button" aria-label="Smaller bottom text" disabled={(project.content.footerSize ?? appearance.fontSize) <= 12} onClick={() => onProjectChange((current) => ({ ...current, content: { ...current.content, footerSize: Math.max(12, (current.content.footerSize ?? current.appearance.fontSize) - 1) } }))}>A<small>−</small></button>
            <output>{project.content.footerSize ?? appearance.fontSize} px</output>
            <button type="button" aria-label="Larger bottom text" disabled={(project.content.footerSize ?? appearance.fontSize) >= 40} onClick={() => onProjectChange((current) => ({ ...current, content: { ...current.content, footerSize: Math.min(40, (current.content.footerSize ?? current.appearance.fontSize) + 1) } }))}>A<small>+</small></button>
          </div>
          <div className="align-control" role="group" aria-label="Text alignment">
            {[{ value: "left", Icon: AlignLeft }, { value: "center", Icon: AlignCenter }, { value: "right", Icon: AlignRight }].map(({ value, Icon }) => <button key={value} type="button" className={project.content.align === value ? "selected" : ""} aria-label={`Align ${value}`} title={`Align ${value}`} onClick={() => onProjectChange((current) => ({ ...current, content: { ...current.content, align: value as TweetProject["content"]["align"] } }))}><Icon size={16} /></button>)}
          </div>
          {project.postType === "quote" && <div className="nested-fields"><div className="subsection-heading">Quoted post</div><Field label="Display name"><TextInput value={project.quote.name} onChange={(event) => onProjectChange((current) => ({ ...current, quote: { ...current.quote, name: event.target.value } }))} /></Field><Field label="Username"><TextInput value={project.quote.handle} onChange={(event) => onProjectChange((current) => ({ ...current, quote: { ...current.quote, handle: event.target.value.replace(/^@/, "") } }))} /></Field><Field label="Quoted text"><textarea className="text-area compact-area" rows={3} value={project.quote.text} onChange={(event) => onProjectChange((current) => ({ ...current, quote: { ...current.quote, text: event.target.value } }))} /></Field><Toggle label="Verified badge" checked={project.quote.verified} onChange={(verified) => onProjectChange((current) => ({ ...current, quote: { ...current.quote, verified } }))} /></div>}
          {project.postType === "thread" && <div className="nested-fields"><div className="subsection-heading">Connected posts</div>{project.threadPosts.map((text, index) => <div className="thread-input" key={`thread-input-${index}`}><div className="thread-input-top"><span>Post {index + 2}</span><button type="button" className="icon-button subtle" aria-label={`Remove post ${index + 2}`} onClick={() => onProjectChange((current) => ({ ...current, threadPosts: current.threadPosts.filter((_, itemIndex) => itemIndex !== index) }))}><Trash2 size={14} /></button></div><textarea className="text-area compact-area" rows={3} value={text} onChange={(event) => onProjectChange((current) => ({ ...current, threadPosts: current.threadPosts.map((item, itemIndex) => itemIndex === index ? event.target.value : item) }))} /></div>)}<button type="button" className="outline-button full-button" onClick={() => onProjectChange((current) => ({ ...current, threadPosts: [...current.threadPosts, ""] }))}><Plus size={15} /> Add another post</button></div>}
          {project.postType === "poll" && <div className="nested-fields"><div className="subsection-heading">Poll results</div>{project.poll.options.map((option, index) => <div className="poll-input-row" key={`option-${index}`}><TextInput value={option.text} placeholder={`Option ${index + 1}`} onChange={(event) => onProjectChange((current) => ({ ...current, poll: { ...current.poll, options: current.poll.options.map((item, itemIndex) => itemIndex === index ? { ...item, text: event.target.value } : item) } }))} /><NumberInput value={option.percent} min={0} max={100} suffix="%" onChange={(percent) => onProjectChange((current) => ({ ...current, poll: { ...current.poll, options: current.poll.options.map((item, itemIndex) => itemIndex === index ? { ...item, percent: Math.min(100, percent) } : item) } }))} />{project.poll.options.length > 2 && <button className="icon-button subtle" type="button" aria-label="Remove poll option" onClick={() => onProjectChange((current) => ({ ...current, poll: { ...current.poll, options: current.poll.options.filter((_, itemIndex) => itemIndex !== index) } }))}><X size={14} /></button>}</div>)}{project.poll.options.length < 4 && <button type="button" className="text-button" onClick={() => onProjectChange((current) => ({ ...current, poll: { ...current.poll, options: [...current.poll.options, { text: "", percent: 0 }] } }))}><Plus size={13} /> Add option</button>}<div className="field-grid"><Field label="Votes"><NumberInput value={project.poll.votes} onChange={(votes) => onProjectChange((current) => ({ ...current, poll: { ...current.poll, votes } }))} /></Field><Field label="Poll status"><TextInput value={project.poll.duration} onChange={(event) => onProjectChange((current) => ({ ...current, poll: { ...current.poll, duration: event.target.value } }))} /></Field></div></div>}
        </Section>

        <Section group="photo" title="Media" description={`${project.media.length} of ${MAX_MEDIA} images`} onReset={() => resetAppearance(["mediaNatural", "mediaLayout", "mediaRatio", "mediaWidth", "imageHeight"], () => ({ media: original.media.map((item) => ({ ...item })) }))}>
          <input ref={mediaInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(event) => void addMedia(event)} />
          <input ref={replaceMediaInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file || !replaceTarget) return;
            if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) { setMediaError("Choose a PNG, JPG, WebP, or GIF image."); return; }
            setUploading(true);
            void fileToDataUrl(file).then((src) => {
              onProjectChange((current) => ({ ...current, media: current.media.map((item) => item.id === replaceTarget ? { ...item, src } : item) }));
              setMediaError("");
            }).catch((error: unknown) => setMediaError(error instanceof Error ? error.message : "Image upload failed.")).finally(() => setUploading(false));
          }} />
          {project.media.length === 0 ? <button type="button" className="upload-dropzone" onClick={() => mediaInput.current?.click()}><span className="upload-icon"><ImagePlus size={19} /></span><strong>{uploading ? "Adding images…" : "Add images to your post"}</strong><span>PNG, JPG, WebP or GIF · up to 12</span></button> : <div className="media-editor-list">{project.media.map((item, index) => <div className="media-editor-card" key={item.id}><img className="media-thumb" src={item.src} alt={`Post media ${index + 1}`} /><div className="media-controls"><div className="media-controls-top"><strong>Image {index + 1}</strong><div><button className="icon-button subtle" type="button" title="Replace image" onClick={() => { setReplaceTarget(item.id); replaceMediaInput.current?.click(); }} aria-label="Replace image"><Upload size={13} /></button><button className="icon-button subtle" type="button" disabled={index === 0} onClick={() => moveMedia(index, -1)} aria-label="Move image earlier"><ArrowUp size={14} /></button><button className="icon-button subtle" type="button" disabled={index === project.media.length - 1} onClick={() => moveMedia(index, 1)} aria-label="Move image later"><ArrowDown size={14} /></button><button className="icon-button subtle danger-text" type="button" aria-label="Remove image" onClick={() => onProjectChange((current) => ({ ...current, media: current.media.filter((mediaItem) => mediaItem.id !== item.id) }))}><Trash2 size={14} /></button></div></div><div className="media-option-grid"><label><span>Fit</span><select value={item.fit} className="select-input mini-select" onChange={(event) => onProjectChange((current) => ({ ...current, media: current.media.map((mediaItem) => mediaItem.id === item.id ? { ...mediaItem, fit: event.target.value as MediaItem["fit"] } : mediaItem) }))}><option value="cover">Cover</option><option value="contain">Contain</option></select></label><label><span>Crop</span><select value={item.position} className="select-input mini-select" onChange={(event) => onProjectChange((current) => ({ ...current, media: current.media.map((mediaItem) => mediaItem.id === item.id ? { ...mediaItem, position: event.target.value } : mediaItem) }))}><option>center</option><option>top</option><option>bottom</option><option>left</option><option>right</option>{item.position.includes("%") && <option value={item.position}>custom</option>}</select></label></div><label className="media-zoom"><span>Zoom</span><input type="range" min="1" max="3" step="0.05" value={item.zoom} onChange={(event) => onProjectChange((current) => ({ ...current, media: current.media.map((mediaItem) => mediaItem.id === item.id ? { ...mediaItem, zoom: Number(event.target.value) } : mediaItem) }))} /></label></div></div>)}</div>}
          {project.media.length > 0 && project.media.length < MAX_MEDIA && <button type="button" className="outline-button full-button add-image-button" onClick={() => mediaInput.current?.click()} disabled={uploading}><Plus size={15} /> {uploading ? "Adding images…" : "Add another image"}</button>}
          <Field label="Photo shape"><select className="select-input" value={appearance.mediaRatio ?? "auto"} onChange={(event) => updateAppearance("mediaRatio", event.target.value)}><option value="auto">Automatic (fills the space)</option><option value="custom">Custom (set width and height)</option><option value="16:9">Wide 16:9</option><option value="4:3">Landscape 4:3</option><option value="1:1">Square 1:1</option><option value="4:5">Portrait 4:5</option><option value="9:16">Tall 9:16</option></select></Field>
          <RangeField label="Frame width" value={appearance.mediaWidth ?? 100} min={30} max={100} step={5} suffix="%" onChange={(value) => updateAppearance("mediaWidth", value)} />
          {(appearance.mediaRatio ?? "auto") === "custom" && <RangeField label="Frame height" value={appearance.imageHeight} min={120} max={800} step={10} suffix=" px" onChange={(value) => updateAppearance("imageHeight", value)} />}
          <span className="field-hint">{["auto", "custom"].includes(appearance.mediaRatio ?? "auto") ? "Each photo shares the frame. With a fixed Post size the photos fill the space that is left." : "The shape applies to every photo, so two 9:16 photos sit side by side as two 9:16 photos. With a fixed Post size they shrink to fit the card."}</span>
          <Toggle label="Show a single photo uncropped" checked={Boolean(appearance.mediaNatural)} onChange={(mediaNatural) => onProjectChange((current) => ({ ...current, appearance: { ...current.appearance, mediaNatural } }))} />
          {project.media.length > 1 && <Field label="Photo layout"><select className="select-input" value={appearance.mediaLayout ?? "grid"} onChange={(event) => updateAppearance("mediaLayout", event.target.value)}><option value="grid">Grid</option><option value="row">Side by side</option><option value="column">Stacked</option></select></Field>}
          <span className="field-hint">On the post: drag a photo to move it, pinch with two fingers to zoom.</span>
          {mediaError && <div className="inline-error" role="alert">{mediaError}</div>}
          {project.media.length > 0 && <button type="button" className="text-button danger-text clear-media" onClick={() => onProjectChange((current) => ({ ...current, media: [] }))}><Trash2 size={13} /> Clear all images</button>}
        </Section>

        <Section group="stats" title="Engagement" description="Post activity" onReset={() => onProjectChange((current) => ({ ...current, engagement: { ...original.engagement, visible: { ...original.engagement.visible } } }))}>
          <Toggle label="Show all stats" checked={engagement.show !== false} onChange={(show) => onProjectChange((current) => ({ ...current, engagement: { ...current.engagement, show } }))} />
          <div className={`metric-editor-list ${engagement.show === false ? "is-off" : ""}`} aria-disabled={engagement.show === false}>
            <MetricField label="Replies" metric="replies" project={project} update={onProjectChange} />
            <MetricField label="Reposts" metric="reposts" project={project} update={onProjectChange} />
            <MetricField label="Likes" metric="likes" project={project} update={onProjectChange} />
            <MetricField label="Views" metric="views" project={project} update={onProjectChange} />
            <MetricField label="Bookmarks" metric="bookmarks" project={project} update={onProjectChange} />
          </div>
          <Field label="Number format"><select className="select-input" value={engagement.numberFormat} onChange={(event) => onProjectChange((current) => ({ ...current, engagement: { ...current.engagement, numberFormat: event.target.value as TweetProject["engagement"]["numberFormat"] } }))}><option value="compact">Compact · 3.2K</option><option value="full">Full · 3,200</option></select></Field>
        </Section>

        <Section group="stats" title="Post information" description="Date and context" onReset={() => onProjectChange((current) => ({ ...current, metadata: { ...original.metadata } }))}>
          <div className="field-grid"><Field label="Date"><TextInput value={metadata.date} onChange={(event) => updateMetadata("date", event.target.value)} /></Field><Field label="Time"><TextInput value={metadata.time} onChange={(event) => updateMetadata("time", event.target.value)} /></Field></div>
          <div className="visibility-list"><Toggle label="Show date" checked={metadata.showDate} onChange={(value) => updateMetadata("showDate", value)} /><Toggle label="Show time" checked={metadata.showTime} onChange={(value) => updateMetadata("showTime", value)} /><Toggle label="Show location" checked={metadata.showLocation} onChange={(value) => updateMetadata("showLocation", value)} /><Toggle label="Show source label" checked={metadata.showSource} onChange={(value) => updateMetadata("showSource", value)} /></div>
          <Field label="Location"><TextInput value={metadata.location} placeholder="e.g. Brooklyn, NY" onChange={(event) => updateMetadata("location", event.target.value)} /></Field>
          <Field label="Source / device"><TextInput value={metadata.source} placeholder="e.g. X for iPhone" onChange={(event) => updateMetadata("source", event.target.value)} /></Field>
        </Section>

        <Section group="style" title="Background and card" description="Color, position and size" onReset={() => resetAppearance(["stageType", "stageColor", "cardX", "cardY", "cardScale", "cardRotate"])}>
          <Field label="Background color"><div className="swatch-row">
            {BACKGROUND_SWATCHES.map((color) => <button key={color} type="button" className="swatch" aria-label={`Background ${color}`} aria-pressed={appearance.stageType === "solid" && appearance.stageColor.toLowerCase() === color} style={{ background: color }} onClick={() => onProjectChange((current) => ({ ...current, appearance: { ...current.appearance, stageType: "solid", stageColor: color } }))} />)}
            <label className="swatch swatch-custom" aria-label="Pick another background color"><input type="color" value={/^#[\da-f]{6}$/i.test(appearance.stageColor) ? appearance.stageColor : "#f1f5f9"} onChange={(event) => onProjectChange((current) => ({ ...current, appearance: { ...current.appearance, stageType: "solid", stageColor: event.target.value } }))} /></label>
          </div></Field>
          <span className="field-hint">Gradient or a photo as the background: Appearance, Background style.</span>
          <RangeField label="Card size" value={appearance.cardScale ?? 100} min={30} max={200} step={1} suffix="%" onChange={(value) => updateAppearance("cardScale", value)} />
          <RangeField label="Rotate card" value={appearance.cardRotate ?? 0} min={-180} max={180} step={1} suffix="°" onChange={(value) => updateAppearance("cardRotate", value)} />
          <RangeField label="Move left / right" value={appearance.cardX ?? 0} min={-600} max={600} step={2} suffix=" px" onChange={(value) => updateAppearance("cardX", value)} />
          <RangeField label="Move up / down" value={appearance.cardY ?? 0} min={-1200} max={1200} step={2} suffix=" px" onChange={(value) => updateAppearance("cardY", value)} />
          <span className="field-hint">On the preview: drag with one finger to move the card, use two fingers to resize and turn it. It snaps to the center, the edges, 100% and 45° steps, with guide lines. Photos keep their own gestures. Pick a Post size first to get more room around the card.</span>
          <button type="button" className="outline-button full-button" disabled={(appearance.cardX ?? 0) === 0 && (appearance.cardY ?? 0) === 0 && (appearance.cardScale ?? 100) === 100 && (appearance.cardRotate ?? 0) === 0} onClick={() => onProjectChange((current) => ({ ...current, appearance: { ...current.appearance, cardX: 0, cardY: 0, cardScale: 100, cardRotate: 0 } }))}>Center the card and reset size</button>
        </Section>

        <Section group="style" title="Post layout" description="Size and spacing" onReset={() => resetAppearance(["padding", "avatarSize", "gap", "imageHeight", "imageRadius", "radius", "borderWidth", "shadow"])}>
          <RangeField label="Post width" value={appearance.postWidth} min={420} max={760} step={10} suffix=" px" onChange={(value) => updateAppearance("postWidth", value)} />
          <RangeField label="Card padding" value={appearance.padding} min={16} max={40} suffix=" px" onChange={(value) => updateAppearance("padding", value)} />
          <RangeField label="Avatar size" value={appearance.avatarSize} min={36} max={64} suffix=" px" onChange={(value) => updateAppearance("avatarSize", value)} />
          <RangeField label="Element spacing" value={appearance.gap} min={8} max={24} suffix=" px" onChange={(value) => updateAppearance("gap", value)} />
          <RangeField label="Media height" value={appearance.imageHeight} min={120} max={800} step={10} suffix=" px" onChange={(value) => updateAppearance("imageHeight", value)} />
          <RangeField label="Media corners" value={appearance.imageRadius} min={0} max={28} suffix=" px" onChange={(value) => updateAppearance("imageRadius", value)} />
          <RangeField label="Card corners" value={appearance.radius} min={0} max={30} suffix=" px" onChange={(value) => updateAppearance("radius", value)} />
          <RangeField label="Border thickness" value={appearance.borderWidth} min={0} max={3} suffix=" px" onChange={(value) => updateAppearance("borderWidth", value)} />
          <RangeField label="Shadow" value={appearance.shadow} min={0} max={32} onChange={(value) => updateAppearance("shadow", value)} />
        </Section>

        <Section group="style" title="Appearance" description="Color and type" onReset={() => resetAppearance(["theme", "background", "textColor", "secondaryColor", "accentColor", "borderColor", "stageType", "stageColor", "stageGradient", "stageImage", "stageOpacity", "stagePosition"])}>
          <Field label="Color theme"><select className="select-input" value={appearance.theme} onChange={(event) => {
            const dim = event.target.value === "dim";
            const dark = dim || event.target.value.includes("dark");
            const theme = event.target.value as TweetProject["appearance"]["theme"];
            onProjectChange((current) => ({ ...current, appearance: { ...current.appearance, theme, background: dim ? "#15202b" : dark ? "#000000" : "#ffffff", textColor: dim ? "#f7f9f9" : dark ? "#e7e9ea" : "#0f1419", secondaryColor: dim ? "#8b98a5" : dark ? "#71767b" : "#536471", borderColor: dim ? "#38444d" : dark ? "#2f3336" : "#eff3f4", stageType: dark ? "solid" : "gradient", stageColor: dark ? "#14181c" : "#f1f5f9", stageGradient: dark ? "linear-gradient(145deg, #14181c, #20272e)" : "linear-gradient(135deg, #eef5f8 0%, #e6edf6 48%, #f1ebf4 100%)" } }));
          }}><option value="light">X Light</option><option value="dark">X Dark</option><option value="dim">X Dim</option><option value="custom-light">Custom Light</option><option value="custom-dark">Custom Dark</option></select></Field>
          <div className="field-grid"><ColorField label="Post background" value={appearance.background} onChange={(value) => updateAppearance("background", value)} /><ColorField label="Text color" value={appearance.textColor} onChange={(value) => updateAppearance("textColor", value)} /><ColorField label="Secondary text" value={appearance.secondaryColor} onChange={(value) => updateAppearance("secondaryColor", value)} /><ColorField label="Accent color" value={appearance.accentColor} onChange={(value) => updateAppearance("accentColor", value)} /><ColorField label="Border color" value={appearance.borderColor} onChange={(value) => updateAppearance("borderColor", value)} /><ColorField label="Badge color" value={appearance.badgeColor} onChange={(value) => updateAppearance("badgeColor", value)} /></div>
          <Field label="Background style"><select className="select-input" value={appearance.stageType} onChange={(event) => updateAppearance("stageType", event.target.value as TweetProject["appearance"]["stageType"])}><option value="solid">Solid color</option><option value="gradient">Gradient</option><option value="image">Image</option></select></Field>
          {appearance.stageType === "solid" && <ColorField label="Canvas color" value={appearance.stageColor} onChange={(value) => updateAppearance("stageColor", value)} />}
          {appearance.stageType === "gradient" && <Field label="Canvas gradient"><TextInput value={appearance.stageGradient} placeholder="linear-gradient(...)" onChange={(event) => updateAppearance("stageGradient", event.target.value)} /></Field>}
          {appearance.stageType === "image" && <div className="background-upload-row"><input ref={backgroundInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => void handleSingleImage(event, (stageImage) => updateAppearance("stageImage", stageImage))} /><button type="button" className="outline-button full-button" onClick={() => backgroundInput.current?.click()}><ImagePlus size={15} /> {appearance.stageImage ? "Change background image" : "Upload background image"}</button>{appearance.stageImage && <button type="button" className="text-button danger-text" onClick={() => updateAppearance("stageImage", "")}><X size={13} /> Remove background</button>}<RangeField label="Image opacity" value={appearance.stageOpacity} min={10} max={100} suffix="%" onChange={(value) => updateAppearance("stageOpacity", value)} /><Field label="Image position"><select className="select-input" value={appearance.stagePosition} onChange={(event) => updateAppearance("stagePosition", event.target.value)}><option>center</option><option>top</option><option>bottom</option><option>left</option><option>right</option></select></Field></div>}
        </Section>

        <Section group="style" title="Typography" description="Fine adjustments" onReset={() => resetAppearance(["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing"])}>
          <Field label="Font family"><select className="select-input" value={appearance.fontFamily} onChange={(event) => updateAppearance("fontFamily", event.target.value as TweetProject["appearance"]["fontFamily"])}><option value="system">System sans</option><option value="serif">Editorial serif</option><option value="georgia">Georgia</option><option value="mono">Monospace</option></select></Field>
          <RangeField label="Font size" value={appearance.fontSize} min={12} max={40} suffix=" px" onChange={(value) => updateAppearance("fontSize", value)} />
          <RangeField label="Font weight" value={appearance.fontWeight} min={300} max={700} step={100} onChange={(value) => updateAppearance("fontWeight", value)} />
          <RangeField label="Line height" value={Math.round(appearance.lineHeight * 100)} min={110} max={180} suffix="%" onChange={(value) => updateAppearance("lineHeight", value / 100)} />
          <RangeField label="Letter spacing" value={appearance.letterSpacing} min={-1} max={2} step={0.1} suffix=" px" onChange={(value) => updateAppearance("letterSpacing", value)} />
        </Section>
        <div className="phone-reset" data-group="style"><button type="button" className="outline-button full-button" onClick={onReset}>Start over</button></div>
      </div>
    </aside>
    </PhoneContext.Provider>
  );
}
