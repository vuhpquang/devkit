import { useCallback, useState } from "react";
import { FileSearch, FolderOpen, MapPin, ShieldCheck } from "lucide-react";
import type { ToolDef } from "../types";
import { Badge, Button, CopyButton, EmptyState, KeyValueList, Notice, Panel, Split, ToolBar, ToolPage, cx } from "../../lib/ui";
import { openFile, saveBytes, useFileDrop, type OpenedFile } from "../../lib/files";
import { formatBytes } from "../../lib/image";
import { openExternal } from "../../lib/openExternal";
import { mimeFor, useBlobUrl } from "../image-converter/files";
import type { Meta } from "../../lib/heavy/exif.heavy";
import { strip } from "./strip";

const EXTS = ["jpg", "jpeg", "png", "webp", "heic", "heif", "avif", "tif", "tiff", "gif"];

function Exif() {
  const [file, setFile] = useState<OpenedFile | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const url = useBlobUrl(file?.bytes, file ? mimeFor(file.name) || `image/${file.name.split(".").pop()?.toLowerCase()}` : "");

  const load = useCallback(async (f: OpenedFile) => {
    setNote(null);
    setError(null);
    setMeta(null);
    setFile(f);
    try {
      setMeta((await import("../../lib/heavy/exif.heavy")).readMeta(f.bytes));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  const { dragging, dropProps } = useFileDrop((f) => void load(f), setError);
  const open = () => void openFile("Image", EXTS).then((f) => f && load(f), (e) => setError(String((e as Error).message ?? e)));

  const clean = async () => {
    if (!file) return;
    try {
      const r = strip(file.bytes);
      if (!r) return setError("Only JPEG, PNG and WebP can be cleaned. Convert this picture with Image Converter first: that also drops its metadata.");
      if (!r.removed.length) return setNote("There is nothing to remove from this file.");
      const name = await saveBytes(file.name.replace(/(\.[^.]+)?$/, "-clean$1"), r.bytes, mimeFor(file.name));
      if (name) setNote(`Saved ${name} without ${r.removed.join(", ")}. The picture itself is unchanged.`);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <ToolPage>
      <ToolBar>
        <Button icon={FolderOpen} onClick={open}>
          Open photo…
        </Button>
        <Button variant="primary" icon={ShieldCheck} disabled={!file} onClick={() => void clean()}>
          Save without metadata…
        </Button>
      </ToolBar>
      {error && <Notice>{error}</Notice>}
      {note && <Notice tone="info">{note}</Notice>}
      <div {...dropProps} className={cx("flex-1 min-h-0 flex rounded-xl", dragging && "ring-2 ring-accent")}>
        {file ? (
          <Split>
            <Panel title="Photo" meta={`${file.name} · ${formatBytes(file.bytes.length)}`}>
              <div className="h-full p-4 grid place-items-center overflow-hidden">{url && <img key={url} src={url} alt={file.name} className="max-w-full max-h-full object-contain" onError={(e) => (e.currentTarget.hidden = true)} />}</div>
            </Panel>
            <div className="min-h-0 overflow-auto flex flex-col gap-3">
              {meta?.gps && (
                <Panel title="Location" icon={MapPin} className="shrink-0" actions={<Badge tone="danger">Private</Badge>}>
                  <div className="px-3 py-2.5 flex items-center gap-2 flex-wrap">
                    <span className="font-mono selectable">
                      {meta.gps.lat.toFixed(6)}, {meta.gps.lon.toFixed(6)}
                    </span>
                    <CopyButton text={`${meta.gps.lat}, ${meta.gps.lon}`} />
                    <Button size="sm" className="ml-auto" onClick={() => void openExternal(`https://www.openstreetmap.org/?mlat=${meta.gps!.lat}&mlon=${meta.gps!.lon}#map=16/${meta.gps!.lat}/${meta.gps!.lon}`)}>
                      Show on a map
                    </Button>
                  </div>
                </Panel>
              )}
              {meta?.groups.map((g) => (
                <Panel key={g.name} title={g.name} className="shrink-0">
                  <KeyValueList copy labelWidth="11rem" rows={g.rows} />
                </Panel>
              ))}
              {meta && !meta.groups.length && !meta.gps && (
                <Panel title="Metadata" className="flex-1">
                  <EmptyState icon={ShieldCheck} title="This photo has no metadata" />
                </Panel>
              )}
            </div>
          </Split>
        ) : (
          <div className="flex-1 rounded-xl border-2 border-dashed border-line-strong flex">
            <EmptyState icon={FileSearch} title="Drop a photo here" className="flex-1">
              See the camera, date and place stored in it, and save a copy without them.
            </EmptyState>
          </div>
        )}
      </div>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "exif",
  name: "Photo Metadata",
  category: "Design",
  description: "See the camera, date and place stored in a photo, and remove them",
  icon: FileSearch,
  keywords: ["exif", "metadata", "gps", "location", "photo", "camera", "strip", "remove", "privacy", "iptc", "xmp"],
  component: Exif,
};
