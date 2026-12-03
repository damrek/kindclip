<script lang="ts">
  /** Monochrome toolbar icons (Lucide-style paths) so the chrome matches macOS. */
  type IconName =
    | "sidebar"
    | "search"
    | "filter"
    | "plus"
    | "folder"
    | "bookOpen"
    | "export"
    | "backup"
    | "restore"
    | "chevron"
    | "chevronsDown"
    | "chevronsUp"
    | "close"
    | "back"
    | "expand"
    | "settings"
    | "sliders"
    | "globe"
    | "sun"
    | "type"
    | "list"
    | "database"
    | "fileText"
    | "inbox"
    | "power"
    | "stats"
    | "edit"
    | "copy"
    | "quote"
    | "check"
    | "star"
    | "bell"
    | "keyboard"
    | "download";

  interface Props {
    name: IconName;
    class?: string;
    /** Fill the shape with the text color (state toggles such as the star). */
    filled?: boolean;
  }

  const { name, class: className = "h-4 w-4", filled = false }: Props = $props();

  const PATHS: Record<IconName, string[]> = {
    sidebar: ["M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "M9 3v18"],
    search: ["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z", "M21 21l-4.35-4.35"],
    filter: ["M4 5h16l-6 7v6l-4 2v-8z"],
    plus: ["M12 5v14", "M5 12h14"],
    folder: [
      "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
    ],
    bookOpen: [
      "M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z",
      "M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z",
    ],
    export: ["M12 3v12", "M8 11l4 4 4-4", "M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"],
    backup: ["M3 4h18v4H3z", "M5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8", "M10 12h4"],
    restore: ["M3 12a9 9 0 1 0 3-6.7L3 8", "M3 3v5h5"],
    download: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M7 10l5 5 5-5", "M12 15V3"],
    chevron: ["M9 18l6-6-6-6"],
    chevronsDown: ["M7 6l5 5 5-5", "M7 13l5 5 5-5"],
    chevronsUp: ["M17 11l-5-5-5 5", "M17 18l-5-5-5 5"],
    close: ["M6 6l12 12", "M18 6L6 18"],
    back: ["M19 12H5", "M12 19l-7-7 7-7"],
    expand: ["M15 3h6v6", "M9 21H3v-6", "M21 3l-7 7", "M3 21l7-7"],
    settings: [
      "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z",
      "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    ],
    sliders: [
      "M21 4h-7",
      "M10 4H3",
      "M21 12h-9",
      "M8 12H3",
      "M21 20h-5",
      "M12 20H3",
      "M14 2v4",
      "M8 10v4",
      "M16 18v4",
    ],
    globe: [
      "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z",
      "M2 12h20",
      "M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z",
    ],
    sun: [
      "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
      "M12 2v2",
      "M12 20v2",
      "M4.93 4.93l1.41 1.41",
      "M17.66 17.66l1.41 1.41",
      "M2 12h2",
      "M20 12h2",
      "M6.34 17.66l-1.41 1.41",
      "M19.07 4.93l-1.41 1.41",
    ],
    type: ["M4 7V4h16v3", "M9 20h6", "M12 4v16"],
    list: ["M8 6h13", "M8 12h13", "M8 18h13", "M3 6h.01", "M3 12h.01", "M3 18h.01"],
    database: [
      "M12 8c4.97 0 9-1.34 9-3s-4.03-3-9-3-9 1.34-9 3 4.03 3 9 3z",
      "M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5",
      "M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3",
    ],
    fileText: [
      "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z",
      "M14 2v4a2 2 0 0 0 2 2h4",
      "M10 9H8",
      "M16 13H8",
      "M16 17H8",
    ],
    inbox: [
      "M22 12h-6l-2 3h-4l-2-3H2",
      "M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z",
    ],
    power: ["M18.36 6.64a9 9 0 1 1-12.73 0", "M12 2v10"],
    stats: ["M3 3v18h18", "M18 17V9", "M13 17V5", "M8 17v-3"],
    edit: ["M12 20h9", "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"],
    copy: [
      "M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z",
      "M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3",
    ],
    quote: [
      "M9 7H5a3 3 0 0 0-3 3v3a3 3 0 0 0 3 3h2v1a3 3 0 0 1-3 3",
      "M21 7h-4a3 3 0 0 0-3 3v3a3 3 0 0 0 3 3h2v1a3 3 0 0 1-3 3",
    ],
    check: ["M20 6L9 17l-5-5"],
    // Five-point star, symmetric around x=12: outer r=9.4, inner r=4.0.
    bell: [
      "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9",
      "M13.73 21a2 2 0 0 1-3.46 0",
    ],
    star: ["M12 2.7 L14.35 8.86 L20.94 9.2 L15.8 13.34 L17.53 19.7 L12 16.1 L6.47 19.7 L8.2 13.34 L3.06 9.2 L9.65 8.86z"],
    keyboard: [
      "M2 6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z",
      "M6 10h.01",
      "M10 10h.01",
      "M14 10h.01",
      "M18 10h.01",
      "M6 14h.01",
      "M18 14h.01",
      "M9 14h6",
    ],
  };
</script>

<svg
  class={className}
  viewBox="0 0 24 24"
  fill={filled ? "currentColor" : "none"}
  stroke="currentColor"
  stroke-width="1.7"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  {#each PATHS[name] as path (path)}
    <path d={path} />
  {/each}
</svg>
