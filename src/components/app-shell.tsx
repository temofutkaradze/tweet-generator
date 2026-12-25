"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowDownToLine, Check, ChevronDown, Command, Copy, Download, Eye, Heart, Image as ImageIcon, Palette, Layers3, Minus, Moon, RotateCcw, Redo2, Save, Sun, Type, Undo2, UserRound, X } from "lucide-react";
import { flushSync } from "react-dom";
import EditorSidebar, { type ToolId } from "@/components/editor-sidebar";
import ExportDialog from "@/components/export-dialog";
import LibraryDialog, { type LibraryTab } from "@/components/library-dialog";
import TweetArtwork from "@/components/tweet-artwork";
import { withBrand } from "@/lib/brand";
import { BUILT_IN_TEMPLATES, createId, DEFAULT_PROJECT, type MediaItem, type ProjectTemplate, type SavedProject, type TweetProject } from "@/lib/model";
import { loadWorkspace, saveWorkspace, type WorkspaceData } from "@/lib/storage";
import { toggleUiTheme, useUiTheme } from "@/lib/theme";

const TOOLS: { id: ToolId; label: string; Icon: typeof Type }[] = [
  { id: "text", label: "Text", Icon: Type },
  { id: "photo", label: "Photo", Icon: ImageIcon },
  { id: "profile", label: "Profile", Icon: UserRound },
  { id: "stats", label: "Stats", Icon: Heart },
  { id: "style", label: "Style", Icon: Palette },
];

function normalizeImportedProject(imported: TweetProject): TweetProject {
  const appearance = { ...DEFAULT_PROJECT.appearance, ...imported.appearance };
  const clamp = (value: number, min: number, max: number, fallback: number) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
  return {
    ...DEFAULT_PROJECT,
    ...imported,
    id: createId("project-import"),
    title: typeof imported.title === "string" ? imported.title.slice(0, 120) : DEFAULT_PROJECT.title,
    postType: ["post", "reply", "quote", "thread", "poll"].includes(imported.postType) ? imported.postType : DEFAULT_PROJECT.postType,
    profile: { ...DEFAULT_PROJECT.profile, ...imported.profile },
    content: {
      ...DEFAULT_PROJECT.content,
      ...imported.content,
      align: ["left", "center", "right"].includes(imported.content?.align) ? imported.content.align : DEFAULT_PROJECT.content.align,
    },
    media: Array.isArray(imported.media) ? imported.media.filter((item) => item && typeof item.id === "string" && typeof item.src === "string").slice(0, 12) : DEFAULT_PROJECT.media,
    engagement: {
      ...DEFAULT_PROJECT.engagement,
      ...imported.engagement,
      visible: { ...DEFAULT_PROJECT.engagement.visible, ...imported.engagement?.visible },
    },
    metadata: { ...DEFAULT_PROJECT.metadata, ...imported.metadata },
    replyContext: typeof imported.replyContext === "string" ? imported.replyContext : DEFAULT_PROJECT.replyContext,
    quote: { ...DEFAULT_PROJECT.quote, ...imported.quote },
    threadPosts: Array.isArray(imported.threadPosts) ? imported.threadPosts.filter((item) => typeof item === "string").slice(0, 20) : DEFAULT_PROJECT.threadPosts,
    poll: {
      ...DEFAULT_PROJECT.poll,
      ...imported.poll,
      options: Array.isArray(imported.poll?.options) ? imported.poll.options.filter((item) => item && typeof item.text === "string").slice(0, 4) : DEFAULT_PROJECT.poll.options,
    },
    appearance: {
      ...appearance,
      postWidth: clamp(appearance.postWidth, 420, 760, DEFAULT_PROJECT.appearance.postWidth),
      padding: clamp(appearance.padding, 16, 40, DEFAULT_PROJECT.appearance.padding),
      avatarSize: clamp(appearance.avatarSize, 36, 64, DEFAULT_PROJECT.appearance.avatarSize),
      imageHeight: clamp(appearance.imageHeight, 120, 800, DEFAULT_PROJECT.appearance.imageHeight),
      mediaWidth: clamp(appearance.mediaWidth, 30, 100, DEFAULT_PROJECT.appearance.mediaWidth),
      stageOpacity: clamp(appearance.stageOpacity, 10, 100, DEFAULT_PROJECT.appearance.stageOpacity),
      cardX: clamp(appearance.cardX, -1200, 1200, 0),
      cardY: clamp(appearance.cardY, -2400, 2400, 0),
      cardScale: clamp(appearance.cardScale, 30, 200, 100),
      cardRotate: clamp(appearance.cardRotate, -180, 180, 0),
    },
  };
}

const PHONE_QUERY = "(max-width: 760px)";
function subscribeToPhone(onChange: () => void) {
  const media = window.matchMedia(PHONE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

// Bring projects saved by earlier versions up to the current defaults, once.
function upgradeProject(project: TweetProject): TweetProject {
  let next = project;
  if (typeof next.profile.handleBelow !== "boolean") next = { ...next, profile: { ...next.profile, handleBelow: true }, appearance: { ...next.appearance, radius: 0 } };
  if (!next.appearance.format) next = { ...next, appearance: { ...next.appearance, format: "phone", postWidth: 420 } };
  return next;
}

export default function AppShell() {
  const uiTheme = useUiTheme();
  const [project, setProject] = useState<TweetProject>(DEFAULT_PROJECT);
  const [currentProjectId, setCurrentProjectId] = useState(DEFAULT_PROJECT.id);
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [templates, setTemplates] = useState<ProjectTemplate[]>(BUILT_IN_TEMPLATES);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryTab, setLibraryTab] = useState<LibraryTab>("templates");
  const [previewZoom, setPreviewZoom] = useState(100);
  const [tool, setTool] = useState<ToolId | null>(null);
  const [history, setHistory] = useState<TweetProject[]>([DEFAULT_PROJECT]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const isPhone = useSyncExternalStore(subscribeToPhone, () => window.matchMedia(PHONE_QUERY).matches, () => false);
  const artworkRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [canvasHeight, setCanvasHeight] = useState(0);
  const [artworkHeight, setArtworkHeight] = useState(0);
  const saveTimer = useRef<number | undefined>(undefined);
  const historyTimer = useRef<number | undefined>(undefined);
  const noticeTimer = useRef<number | undefined>(undefined);

  // The artwork is always laid out at its real width and only scaled visually,
  // so the exported image is identical on phones and desktops.
  useEffect(() => {
    const canvas = canvasRef.current;
    const artwork = artworkRef.current;
    if (!canvas || !artwork) return;
    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(canvas);
      setCanvasWidth(canvas.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
      setCanvasHeight(canvas.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom));
      setArtworkHeight(artwork.offsetHeight);
    });
    observer.observe(canvas);
    observer.observe(artwork);
    return () => observer.disconnect();
  }, []);

  // On phones the on-screen keyboard covers the page, so size the app to what is actually visible.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [visibleHeight, setVisibleHeight] = useState<number | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !isPhone) return;
    const update = () => {
      if (viewport.scale > 1.01) return;
      const open = window.innerHeight - viewport.height > 150;
      setKeyboardOpen(open);
      setVisibleHeight(open ? viewport.height : null);
      if (open) window.scrollTo(0, 0);
    };
    viewport.addEventListener("resize", update);
    return () => viewport.removeEventListener("resize", update);
  }, [isPhone]);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 3500);
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") void navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);

  useEffect(() => {
    let mounted = true;
    void loadWorkspace().then((workspace) => {
      if (!mounted) return;
      const current = upgradeProject(workspace.currentProject ?? DEFAULT_PROJECT);
      setProject(current);
      setCurrentProjectId(workspace.currentProjectId || current.id || DEFAULT_PROJECT.id);
      setProjects((workspace.projects ?? []).map((item) => ({ ...item, project: upgradeProject(item.project) })));
      setTemplates(workspace.templates?.length
        ? workspace.templates.map((item) => item.builtIn ? { ...item, appearance: { ...item.appearance, radius: 0 } } : item)
        : BUILT_IN_TEMPLATES);
      setHistory([current]);
      setHistoryIndex(0);
      setLoaded(true);
    }).catch(() => {
      if (!mounted) return;
      setLoaded(true);
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (historyTimer.current) window.clearTimeout(historyTimer.current);
    historyTimer.current = window.setTimeout(() => {
      const current = history[historyIndex];
      if (current && JSON.stringify(current) === JSON.stringify(project)) return;
      const next = history.slice(0, historyIndex + 1);
      next.push(project);
      if (next.length > 60) next.shift();
      setHistory(next);
      setHistoryIndex(next.length - 1);
    }, 420);
    return () => { if (historyTimer.current) window.clearTimeout(historyTimer.current); };
  }, [project, loaded, historyIndex, history]);

  useEffect(() => {
    if (!loaded) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      setSaving(true);
      const savedProjects = projects.map((item) => item.id === currentProjectId
        ? { ...item, title: project.title, updatedAt: new Date().toISOString(), project }
        : item);
      const workspace: WorkspaceData = { projects: savedProjects, templates, currentProjectId, currentProject: project };
      void saveWorkspace(workspace).then(({ durable }) => {
        setSaving(false);
        if (!durable) showNotice("Saved in browser fallback storage. Large images may need more space.");
      }).catch((error: unknown) => {
        setSaving(false);
        showNotice(error instanceof Error ? error.message : "The project could not be saved in this browser.");
      });
    }, 650);
    return () => { if (saveTimer.current) window.clearTimeout(saveTimer.current); };
  }, [project, projects, templates, currentProjectId, loaded, showNotice]);

  // Write the live edits back into the saved list, so switching projects cannot restore an old copy.
  const withCurrent = useCallback((items: SavedProject[]) => items.map((item) => item.id === currentProjectId && item.project !== project
    ? { ...item, title: project.title, updatedAt: new Date().toISOString(), project }
    : item), [currentProjectId, project]);

  // Before replacing the editor contents, also keep an edited draft that was never saved.
  const keepCurrent = () => setProjects((items) => {
    if (items.some((item) => item.id === currentProjectId)) return withCurrent(items);
    const untouched = [DEFAULT_PROJECT, withBrand(DEFAULT_PROJECT)].some((base) => JSON.stringify({ ...base, id: project.id }) === JSON.stringify(project));
    if (untouched) return items;
    const id = createId("project");
    return [...items, { id, title: project.title || "Untitled project", updatedAt: new Date().toISOString(), project: { ...project, id } }];
  });

  const undo = useCallback(() => {
    if (historyIndex <= 0) return;
    setHistoryIndex((index) => Math.max(0, index - 1));
    setProject(history[historyIndex - 1]);
  }, [history, historyIndex]);

  const redo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    setHistoryIndex((index) => Math.min(history.length - 1, index + 1));
    setProject(history[historyIndex + 1]);
  }, [history, historyIndex]);

  const saveNow = useCallback(async () => {
    if (!loaded) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    setSaving(true);
    try {
      const { durable } = await saveWorkspace({ projects: withCurrent(projects), templates, currentProjectId, currentProject: project });
      setSaving(false);
      showNotice(durable ? "Project saved" : "Saved in browser fallback storage");
    } catch (error) {
      setSaving(false);
      showNotice(error instanceof Error ? error.message : "Could not save this project.");
    }
  }, [loaded, projects, templates, currentProjectId, project, showNotice, withCurrent]);

  const openExport = useCallback(() => setExportOpen(true), []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const target = event.target;
      const editingText = target instanceof HTMLElement && (target.matches("input:not([type=range]):not([type=checkbox]):not([type=color]), textarea, select") || target.isContentEditable);
      const key = event.key.toLowerCase();
      if (key === "s") {
        event.preventDefault();
        void saveNow();
      } else if (key === "e") {
        if (editingText) return;
        event.preventDefault();
        openExport();
      } else if (key === "z" && !editingText) {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [saveNow, openExport, undo, redo]);

  const updateProject = useCallback((update: (current: TweetProject) => TweetProject) => setProject(update), []);
  const changeMedia = useCallback((id: string, changes: Partial<MediaItem>) => setProject((current) => ({ ...current, media: current.media.map((item) => item.id === id ? { ...item, ...changes } : item) })), []);
  const changeCard = useCallback((changes: Partial<Pick<TweetProject["appearance"], "cardX" | "cardY" | "cardScale" | "cardRotate">>) => setProject((current) => ({ ...current, appearance: { ...current.appearance, ...changes } })), []);
  const showTool = (next: ToolId, focusId?: string) => {
    // Render first, then focus inside the same tap so iOS still opens the keyboard.
    flushSync(() => setTool(next));
    const section = document.querySelector<HTMLDetailsElement>(`details[data-group="${next}"]`);
    if (section) section.open = true;
    document.querySelector(".sidebar-scroll")?.scrollTo(0, 0);
    if (!focusId) return;
    const field = document.getElementById(focusId);
    field?.focus({ preventScroll: true });
    if (field instanceof HTMLTextAreaElement) field.setSelectionRange(field.value.length, field.value.length);
    field?.scrollIntoView({ block: "center" });
  };
  const resetPost = () => {
    setProject(withBrand({ ...DEFAULT_PROJECT, id: currentProjectId }));
    showNotice("Post reset. Tap Undo to restore.");
  };
  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;
  const sortedProjects = useMemo(() => projects.map((item) => item.id === currentProjectId
    ? { ...item, title: project.title, updatedAt: new Date().toISOString(), project }
    : item).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [projects, currentProjectId, project]);

  const openLibrary = (tab: LibraryTab) => {
    setLibraryTab(tab);
    setLibraryOpen(true);
  };

  const applyTemplate = (template: ProjectTemplate) => {
    setProject((current) => ({ ...current, appearance: { ...template.appearance, format: current.appearance.format, postWidth: current.appearance.postWidth, ratio: current.appearance.ratio, hideFooter: current.appearance.hideFooter, plain: current.appearance.plain, mediaNatural: current.appearance.mediaNatural, mediaRatio: current.appearance.mediaRatio, mediaWidth: current.appearance.mediaWidth, centerCard: current.appearance.centerCard, cardX: current.appearance.cardX, cardY: current.appearance.cardY, cardScale: current.appearance.cardScale, cardRotate: current.appearance.cardRotate, mediaLayout: current.appearance.mediaLayout, watermark: current.appearance.watermark, watermarkCorner: current.appearance.watermarkCorner } }));
    setLibraryOpen(false);
    showNotice(`${template.name} applied`);
  };

  const saveTemplate = (name: string) => {
    const template: ProjectTemplate = { id: createId("template"), name, description: "Saved from your current appearance.", appearance: { ...project.appearance } };
    setTemplates((items) => [...items.filter((item) => item.id !== template.id), template]);
    showNotice("Template saved");
  };

  const renameTemplate = (id: string, name: string) => setTemplates((items) => items.map((item) => item.id === id ? { ...item, name } : item));
  const duplicateTemplate = (template: ProjectTemplate, name: string) => setTemplates((items) => [...items, { ...template, id: createId("template"), name, builtIn: false }]);
  const deleteTemplate = (id: string) => setTemplates((items) => items.filter((item) => item.id !== id));
  const resetTemplates = () => setTemplates(BUILT_IN_TEMPLATES);

  const saveProjectAs = (name: string) => {
    const id = createId("project");
    const copy = { ...project, id, title: name || "Untitled project" };
    const saved: SavedProject = { id, title: copy.title, updatedAt: new Date().toISOString(), project: copy };
    setProjects((items) => [...withCurrent(items), saved]);
    setCurrentProjectId(id);
    setProject(copy);
    showNotice("Project copy saved");
  };

  const openProject = (saved: SavedProject) => {
    keepCurrent();
    setCurrentProjectId(saved.id);
    setProject(saved.project);
    setHistory([saved.project]);
    setHistoryIndex(0);
    setLibraryOpen(false);
    showNotice(`Opened ${saved.title}`);
  };

  const renameProject = (id: string, title: string) => {
    setProjects((items) => items.map((item) => item.id === id ? { ...item, title, project: { ...item.project, title } } : item));
    if (id === currentProjectId) setProject((current) => ({ ...current, title }));
  };

  const duplicateProject = (saved: SavedProject, title: string) => {
    const id = createId("project");
    const copy = { ...saved.project, id, title };
    setProjects((items) => [...items, { id, title, updatedAt: new Date().toISOString(), project: copy }]);
    showNotice("Project duplicated");
  };

  const deleteProject = (id: string) => {
    setProjects((items) => items.filter((item) => item.id !== id));
    if (id === currentProjectId) {
      setCurrentProjectId(DEFAULT_PROJECT.id);
      setProject(DEFAULT_PROJECT);
      setHistory([DEFAULT_PROJECT]);
      setHistoryIndex(0);
    }
  };

  const importProject = (imported: TweetProject) => {
    const normalized = normalizeImportedProject(imported);
    const { id } = normalized;
    keepCurrent();
    setProject(normalized);
    setCurrentProjectId(id);
    setHistory([normalized]);
    setHistoryIndex(0);
    showNotice("Project imported");
  };

  const duplicateCurrent = () => saveProjectAs(`${project.title || "Untitled project"} copy`);
  const toggleTheme = () => toggleUiTheme(uiTheme);
  const artworkWidth = project.appearance.postWidth + 80;
  // Show the whole post; on phones never shrink it so far that it cannot be read or touched.
  const fitHeight = canvasHeight && artworkHeight ? Math.max(canvasHeight / artworkHeight, isPhone ? 0.4 : 0) : 1;
  const previewScale = (canvasWidth ? Math.min(1, canvasWidth / artworkWidth, fitHeight) : 1) * (previewZoom / 100);

  return (
    <main className={`app-shell ${keyboardOpen ? "keyboard-open" : ""}`} style={visibleHeight ? { height: visibleHeight } : undefined}>
      <header className="topbar">
        <div className="brand-block"><div className="brand-mark" aria-hidden="true"><span>p</span><i /></div><div className="brand-copy"><strong>postcraft</strong><span>Post studio</span></div></div>
        <div className="topbar-divider" />
        <div className="project-name-block"><button className="project-name-button" type="button" onClick={() => openLibrary("projects")} title="Manage projects"><span>{project.title || "Untitled post"}</span><ChevronDown size={14} /></button></div>
        <div className="topbar-center-actions"><button className="toolbar-button" type="button" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)"><Undo2 size={16} /><span>Undo</span></button><button className="toolbar-button" type="button" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)"><Redo2 size={16} /><span>Redo</span></button><span className="toolbar-rule" /><button className="toolbar-button reset-button" type="button" onClick={resetPost} title="Reset to the starter post"><RotateCcw size={15} /><span>Reset</span></button></div>
        <div className="topbar-actions"><span className={`save-state ${saving ? "is-saving" : ""}`}><i />{saving ? "Saving" : "Saved"}</span><button className="theme-toggle" type="button" aria-label={`Switch to ${uiTheme === "dark" ? "light" : "dark"} mode`} onClick={toggleTheme} title={`Switch to ${uiTheme === "dark" ? "light" : "dark"} mode`}>{uiTheme === "dark" ? <Sun size={15} /> : <Moon size={15} />}<span>{uiTheme === "dark" ? "Light mode" : "Dark mode"}</span></button><button className="toolbar-button library-trigger" type="button" aria-label="Open templates" onClick={() => openLibrary("templates")}><Layers3 size={16} /><span>Templates</span></button><button className="toolbar-button projects-trigger" type="button" aria-label="Manage projects" onClick={() => openLibrary("projects")}><Save size={16} /><span>Projects</span></button><button className="primary-button export-button" type="button" aria-label="Export post artwork" onClick={openExport}><ArrowDownToLine size={16} /><span>Export</span></button></div>
      </header>
      <div className="workspace">
        <div className={`editor-pane ${tool ? "" : "is-closed"}`}>
          <div className="tool-header"><strong>{TOOLS.find((item) => item.id === tool)?.label}</strong><button type="button" onClick={() => setTool(null)}><Check size={18} /> Done</button></div>
          <EditorSidebar project={project} activeTool={tool} isPhone={isPhone} onProjectChange={updateProject} onReset={resetPost} />
        </div>
        <section className="preview-pane" aria-label="Live post preview">
          <div className="preview-toolbar"><div className="preview-heading"><span className="preview-icon"><Eye size={15} /></span><div><strong>Preview</strong></div></div><div className="preview-tools"><div className="zoom-controls"><button type="button" aria-label="Zoom out" title="Zoom out" disabled={previewZoom <= 50} onClick={() => setPreviewZoom((value) => Math.max(50, value - 10))}><Minus size={14} /></button><span>{previewZoom}%</span><button type="button" aria-label="Zoom in" title="Zoom in" disabled={previewZoom >= 150} onClick={() => setPreviewZoom((value) => Math.min(150, value + 10))}><span className="plus-glyph">+</span></button></div><button type="button" className="preview-export-link" onClick={openExport}><Download size={14} /> Export artwork</button></div></div>
          <div className="preview-canvas-scroll" ref={canvasRef}><div className="artwork-frame" style={{ width: artworkWidth * previewScale, height: artworkHeight * previewScale }}><div className="artwork-measure" ref={artworkRef} style={{ width: artworkWidth, transform: `scale(${previewScale})` }}><TweetArtwork project={project} onChangeCard={changeCard} onChangeMedia={changeMedia} onEditMedia={() => showTool("photo")} onEditText={() => showTool("text", "post-text")} onEditProfile={() => showTool("profile")} /></div></div></div>
          <div className="preview-foot"><span className="shortcut-hint"><Command size={12} /> Ctrl + E to export</span><button type="button" className="duplicate-shortcut" onClick={duplicateCurrent}><Copy size={13} /> Duplicate project</button></div>
        </section>
      </div>
      <nav className="tool-bar" aria-label="Editing tools">{TOOLS.map(({ id, label, Icon }) => <button key={id} type="button" className={tool === id ? "active" : ""} aria-pressed={tool === id} onClick={() => tool === id ? setTool(null) : showTool(id)}><Icon size={20} />{label}</button>)}</nav>
      {notice && <div className="toast-notice" role="status"><Check size={15} />{notice}<button aria-label="Dismiss message" onClick={() => setNotice("")}><X size={13} /></button></div>}
      {exportOpen && <ExportDialog targetRef={artworkRef} project={project} onClose={() => setExportOpen(false)} />}
      {libraryOpen && <LibraryDialog tab={libraryTab} onTabChange={setLibraryTab} project={project} projects={sortedProjects} templates={templates} currentProjectId={currentProjectId} onClose={() => setLibraryOpen(false)} onApplyTemplate={applyTemplate} onSaveTemplate={saveTemplate} onRenameTemplate={renameTemplate} onDuplicateTemplate={duplicateTemplate} onDeleteTemplate={deleteTemplate} onResetTemplates={resetTemplates} onOpenProject={openProject} onSaveProjectAs={saveProjectAs} onRenameProject={renameProject} onDuplicateProject={duplicateProject} onDeleteProject={deleteProject} onImportProject={importProject} />}
    </main>
  );
}
