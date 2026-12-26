import { useCallback, useMemo, useState } from "react";
import { AppWindow, Archive, FolderOpen } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, ColorField, CopyButton, EmptyState, Notice, Panel, Slider, Spinner, Toggle, ToolBar, ToolPage, cx } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { saveBytes } from "../../lib/files";
import { shortcut } from "../../lib/platform";
import { CHECKER, pickImages, useImageInput, type ImageFile } from "../image-converter/files";
import { PLATFORMS, WEB_HTML, pack, shots, type Platform, type Shot } from "./logic";
import { drawIcon, loadSource, renderPng, type Source } from "./render";

/** The pictures worth looking at, one per kind. */
const SHOWN = ["icon-1024.png", "icon-256.png", "icon-32.png", "-xxhdpi/ic_launcher.png", "-xxhdpi/ic_launcher_round.png", "-xxhdpi/ic_launcher_foreground.png", "favicon-16.png", "favicon-32.png", "apple-touch-icon.png", "icon-maskable-512.png"];

function AppIcon() {
  const [platforms, setPlatforms] = useSaved<Platform[]>("platforms", ["ios", "macos", "android", "web"]);
  const [background, setBackground] = useSaved("background", "#ffffff");
  const [fill, setFill] = useSaved("fill", false);
  const [padding, setPadding] = useSaved("padding", 0);
  const [source, setSource] = useState<Source | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback((f: ImageFile) => {
    loadSource(f).then(
      (s) => (setSource(s), setError(null)),
      (e) => setError((e as Error).message),
    );
  }, []);
  const { dragging, dropProps } = useImageInput((f) => f[0] && load(f[0]), setError);
  const open = () => void pickImages(false).then((f) => f[0] && load(f[0]), (e) => setError(String((e as Error).message ?? e)));

  const list = useMemo(() => shots(platforms), [platforms]);
  const previews = useMemo(() => {
    if (!source) return [];
    return list.filter((s) => SHOWN.some((n) => s.path.endsWith(n))).map((s) => ({ shot: s, url: drawIcon(source, { ...s, size: s.size > 512 ? 512 : s.size }, background, fill, padding).toDataURL() }));
  }, [source, list, background, fill, padding]);

  const save = async () => {
    if (!source) return;
    setBusy(true);
    try {
      const pictures: Record<string, Uint8Array> = {};
      for (const s of list) pictures[s.path] = await renderPng(source, s, background, fill, padding);
      await saveBytes("app-icons.zip", pack(platforms, background, pictures), "application/zip");
      setError(null);
    } catch (e) {
      setError(`Couldn't save: ${(e as Error).message ?? e}`);
    } finally {
      setBusy(false);
    }
  };
  const small = source && !source.vector && Math.min(source.width, source.height) < 1024;

  return (
    <ToolPage>
      <ToolBar
        end={
          <Button variant="primary" icon={Archive} disabled={!source || !platforms.length || busy} onClick={() => void save()}>
            {busy ? <Spinner /> : null}Save {list.length} icons…
          </Button>
        }
      >
        <Button icon={FolderOpen} onClick={open}>
          Open image…
        </Button>
        {PLATFORMS.map((p) => (
          <Toggle key={p.value} on={platforms.includes(p.value)} onToggle={() => setPlatforms(platforms.includes(p.value) ? platforms.filter((x) => x !== p.value) : [...platforms, p.value])}>
            {p.label}
          </Toggle>
        ))}
      </ToolBar>
      {error && <Notice>{error}</Notice>}
      {small && <Notice tone="info">This picture is {source.width} × {source.height}. Large icons will look soft: use 1024 × 1024 or an SVG.</Notice>}
      <div {...dropProps} className={cx("flex-1 min-h-0 flex flex-col gap-3 rounded-xl", dragging && "ring-2 ring-accent")}>
        {source ? (
          <>
            <Panel title="Adjust" meta={source.name} className="shrink-0" bodyClassName="p-4 flex flex-wrap items-end gap-x-6 gap-y-3">
              <ColorField label="Background" value={background} onChange={setBackground} />
              <div className="w-52">
                <Slider label="Padding" value={padding} onChange={setPadding} min={0} max={25} unit="%" />
              </div>
              <Toggle on={fill} onToggle={() => setFill((v) => !v)} title="iOS, round, Play Store and maskable icons always get the background">
                Fill every icon
              </Toggle>
            </Panel>
            <Panel title="Preview" icon={AppWindow} className="flex-1" bodyClassName="overflow-auto" actions={platforms.includes("web") ? <span className="flex items-center text-sm text-fg-muted">HTML tags<CopyButton text={WEB_HTML} label="Copy the link tags for the page's head" /></span> : undefined}>
              <ul className="p-4 flex flex-wrap gap-5 items-end">
                {previews.map(({ shot, url }) => (
                  <Preview key={shot.path} shot={shot} url={url} />
                ))}
              </ul>
            </Panel>
          </>
        ) : (
          <div className="flex-1 rounded-xl border-2 border-dashed border-line-strong flex">
            <EmptyState icon={AppWindow} title="Drop your icon here" className="flex-1">
              <p>An SVG, or a square PNG of 1024 × 1024. You can also paste one ({shortcut("⌘V")}).</p>
            </EmptyState>
          </div>
        )}
      </div>
    </ToolPage>
  );
}

function Preview({ shot, url }: { shot: Shot; url: string }) {
  const side = Math.max(16, Math.min(112, shot.size));
  const parts = shot.path.split("/");
  return (
    <li className="flex flex-col items-center gap-2 w-32">
      <img src={url} alt="" width={side} height={side} style={CHECKER} />
      <span className="text-center text-sm min-w-0 max-w-full">
        <span className="block text-fg-muted">{PLATFORMS.find((p) => p.value === parts[0])?.label}</span>
        <span className="block text-fg-faint truncate" title={shot.path}>
          {parts[parts.length - 1].replace(/\.png$/, "")} · {shot.size}
        </span>
      </span>
    </li>
  );
}

export const tool: ToolDef = {
  id: "app-icon",
  name: "App Icon Maker",
  category: "Design",
  description: "Every icon size for iOS, macOS, Android and the web from one picture",
  icon: AppWindow,
  keywords: ["app icon", "favicon", "ico", "ios", "android", "macos", "appiconset", "mipmap", "maskable", "manifest", "pwa"],
  component: AppIcon,
};
