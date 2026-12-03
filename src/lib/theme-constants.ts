export const UI_THEME_STORAGE_KEY = "postcraft-ui-theme";
export const UI_THEME_CHANGE_EVENT = "postcraft-ui-theme-change";
export const UI_THEME_MEDIA_QUERY = "(prefers-color-scheme: dark)";

export const themeBootstrapScript = `(()=>{let saved=null;try{saved=localStorage.getItem("${UI_THEME_STORAGE_KEY}")}catch{}let theme=saved==="dark"||saved==="light"?saved:"light";if(saved!=="dark"&&saved!=="light"){try{theme=matchMedia("${UI_THEME_MEDIA_QUERY}").matches?"dark":"light"}catch{}}const root=document.documentElement;root.dataset.uiTheme=theme;root.style.colorScheme=theme})();`;
