"use client";

import { useRef, useState } from "react";
import { BookmarkPlus, Copy, Download, FileJson, FolderOpen, Pencil, Plus, RotateCcw, Save, Trash2, Upload, X } from "lucide-react";
import { createId, type ProjectTemplate, type SavedProject, type TweetProject } from "@/lib/model";

export type LibraryTab = "templates" | "projects";

interface LibraryDialogProps {
  tab: LibraryTab;
  onTabChange: (tab: LibraryTab) => void;
  project: TweetProject;
  projects: SavedProject[];
  templates: ProjectTemplate[];
  currentProjectId: string;
  onClose: () => void;
  onApplyTemplate: (template: ProjectTemplate) => void;
  onSaveTemplate: (name: string) => void;
  onRenameTemplate: (id: string, name: string) => void;
  onDuplicateTemplate: (template: ProjectTemplate, name: string) => void;
  onDeleteTemplate: (id: string) => void;
  onResetTemplates: () => void;
  onOpenProject: (saved: SavedProject) => void;
  onSaveProjectAs: (name: string) => void;
  onRenameProject: (id: string, name: string) => void;
  onDuplicateProject: (saved: SavedProject, name: string) => void;
  onDeleteProject: (id: string) => void;
  onImportProject: (project: TweetProject) => void;
}

export default function LibraryDialog(props: LibraryDialogProps) {
  const importInput = useRef<HTMLInputElement>(null);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");

  const promptName = (message: string, initial: string) => window.prompt(message, initial)?.trim() ?? "";
  const exportProject = () => {
    const blob = new Blob([JSON.stringify(props.project, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${props.project.title.trim().replace(/[^\w-]+/g, "-") || "post"}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as Partial<TweetProject>;
      if (typeof parsed !== "object" || !parsed || typeof parsed.title !== "string" || !parsed.profile || typeof parsed.profile.name !== "string" || typeof parsed.profile.handle !== "string" || !parsed.content || typeof parsed.content.text !== "string" || !parsed.appearance || typeof parsed.appearance.background !== "string") throw new Error("This file is not a Postcraft project.");
      props.onImportProject({ ...props.project, ...parsed, id: createId("project-import") } as TweetProject);
      setError("");
      props.onClose();
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "This project file could not be opened.");
    }
  };

  return (
    <div className="dialog-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) props.onClose(); }}>
      <section className="library-dialog" role="dialog" aria-modal="true" aria-labelledby="library-title">
        <div className="dialog-heading"><div><span className="eyebrow">YOUR WORKSPACE</span><h2 id="library-title">Projects & templates</h2><p>Keep your favorite looks and drafts close at hand.</p></div><button className="icon-button" onClick={props.onClose} aria-label="Close library"><X size={18} /></button></div>
        <div className="library-tabs" role="tablist"><button role="tab" aria-selected={props.tab === "templates"} className={props.tab === "templates" ? "active" : ""} onClick={() => { props.onTabChange("templates"); setError(""); }}><BookmarkPlus size={15} /> Templates <span>{props.templates.length}</span></button><button role="tab" aria-selected={props.tab === "projects"} className={props.tab === "projects" ? "active" : ""} onClick={() => { props.onTabChange("projects"); setError(""); }}><FolderOpen size={15} /> Projects <span>{props.projects.length}</span></button></div>
        <div className="library-body">
          {props.tab === "templates" ? <>
            <div className="library-intro-row"><div><h3>Starting points</h3><p>Apply a look without changing your post content or media.</p></div><button className="text-button" onClick={props.onResetTemplates}><RotateCcw size={13} /> Restore defaults</button></div>
            <div className="template-grid">{props.templates.map((template) => <article className="template-card" key={template.id}><div className="template-swatch" style={{ background: template.appearance.stageType === "gradient" ? template.appearance.stageGradient : template.appearance.stageType === "image" && template.appearance.stageImage ? `url(${template.appearance.stageImage}) center/cover` : template.appearance.stageColor }}><div className="template-swatch-post" style={{ background: template.appearance.background, color: template.appearance.textColor, borderColor: template.appearance.borderColor }}><i style={{ background: template.appearance.accentColor }} /><span /><span /></div><span className="template-swatch-caption" style={{ color: template.appearance.textColor }}>Aa</span></div><div className="template-card-copy"><div><strong>{template.name}</strong><span>{template.description}</span></div>{template.builtIn ? <span className="built-in-tag">Built in</span> : <div className="template-actions"><button className="icon-button subtle" title="Rename template" aria-label={`Rename ${template.name}`} onClick={() => { const value = promptName("Rename template", template.name); if (value) props.onRenameTemplate(template.id, value); }}><Pencil size={13} /></button><button className="icon-button subtle" title="Duplicate template" aria-label={`Duplicate ${template.name}`} onClick={() => { const value = promptName("Duplicate template as", `${template.name} copy`); if (value) props.onDuplicateTemplate(template, value); }}><Copy size={13} /></button><button className="icon-button subtle danger-text" title="Delete template" aria-label={`Delete ${template.name}`} onClick={() => props.onDeleteTemplate(template.id)}><Trash2 size={13} /></button></div>}</div><button className="template-apply" onClick={() => props.onApplyTemplate(template)}>Use template</button></article>)}</div>
            <div className="library-create-row"><div><strong>Save your current look</strong><span>Save color, spacing and typography for later.</span></div><div className="inline-create"><input className="text-input" value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Template name" onKeyDown={(event) => { if (event.key === "Enter" && newName.trim()) { props.onSaveTemplate(newName.trim()); setNewName(""); } }} /><button className="primary-button small-button" disabled={!newName.trim()} onClick={() => { props.onSaveTemplate(newName.trim()); setNewName(""); }}><Save size={14} /> Save look</button></div></div>
          </> : <>
            <div className="library-intro-row"><div><h3>Saved projects</h3><p>Open a saved draft or create a copy to start a new post.</p></div><div className="project-tools"><button className="icon-button" title="Import project JSON" aria-label="Import project JSON" onClick={() => importInput.current?.click()}><Upload size={15} /></button><button className="icon-button" title="Export current project JSON" aria-label="Export current project JSON" onClick={exportProject}><FileJson size={15} /></button><input ref={importInput} type="file" accept="application/json,.json" hidden onChange={(event) => void handleImport(event)} /></div></div>
            <div className="current-project-card"><div className="current-project-icon"><Save size={17} /></div><div><strong>Save a new project</strong><span>The current draft is auto-saved locally.</span></div><div className="inline-create"><input className="text-input" value={newName} onChange={(event) => setNewName(event.target.value)} placeholder={props.project.title || "Project name"} onKeyDown={(event) => { if (event.key === "Enter") { const name = newName.trim() || props.project.title; props.onSaveProjectAs(name); setNewName(""); } }} /><button className="primary-button small-button" onClick={() => { props.onSaveProjectAs(newName.trim() || props.project.title); setNewName(""); }}><Plus size={14} /> Save copy</button></div></div>
            {props.projects.length ? <div className="project-list">{props.projects.map((saved) => <article className={`saved-project ${saved.id === props.currentProjectId ? "current" : ""}`} key={saved.id}><div className="saved-project-icon"><FileJson size={17} /></div><div className="saved-project-copy"><strong>{saved.title || "Untitled project"}{saved.id === props.currentProjectId && <span className="current-tag">Current</span>}</strong><span>Updated {new Date(saved.updatedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span></div><button className="open-project-button" onClick={() => props.onOpenProject(saved)}><FolderOpen size={14} /> Open</button><div className="project-actions"><button className="icon-button subtle" title="Rename project" aria-label={`Rename ${saved.title}`} onClick={() => { const value = promptName("Rename project", saved.title); if (value) props.onRenameProject(saved.id, value); }}><Pencil size={13} /></button><button className="icon-button subtle" title="Duplicate project" aria-label={`Duplicate ${saved.title}`} onClick={() => { const value = promptName("Duplicate project as", `${saved.title} copy`); if (value) props.onDuplicateProject(saved, value); }}><Copy size={13} /></button><button className="icon-button subtle danger-text" title="Delete project" aria-label={`Delete ${saved.title}`} onClick={() => props.onDeleteProject(saved.id)}><Trash2 size={13} /></button></div></article>)}</div> : <div className="empty-library"><FolderOpen size={22} /><strong>No saved copies yet</strong><span>Save a copy above to keep it in your project list.</span></div>}
          </>}
          {error && <div className="inline-error" role="alert">{error}</div>}
        </div>
        <div className="library-footer"><span><Download size={13} /> Stored in this browser only</span><button className="secondary-button small-button" onClick={props.onClose}>Done</button></div>
      </section>
    </div>
  );
}
