import { useCallback, useState } from "react";
import { ExternalLink, FolderOpen, ImageDown, QrCode, ScanLine } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, CopyButton, EditorPane, EmptyState, Field, Notice, Panel, Segmented, Split, Switch, TextInput, ToolBar, ToolPage, cx } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useHandoffText } from "../../lib/toolActive";
import { useAsync } from "../../lib/useAsync";
import { saveBytes } from "../../lib/files";
import { svgToPng, svgSize } from "../../lib/svgPng";
import { openExternal } from "../../lib/openExternal";
import { shortcut } from "../../lib/platform";
import type { Level } from "../../lib/heavy/qr.heavy";
import { pickImages, useBlobUrl, useImageInput, type ImageFile } from "../image-converter/files";
import { linkIn, scales, wifiText, type Kind, type Wifi } from "./logic";

type Mode = "create" | "read";
const engine = () => import("../../lib/heavy/qr.heavy");

function Create() {
  const handoff = useHandoffText();
  const [kind, setKind] = useSaved<Kind>("kind", "text", { valid: (v) => v === "text" || v === "wifi", prefer: handoff ? "text" : undefined });
  const [text, setText] = useSaved("text", "", { prefer: handoff?.text });
  const [network, setNetwork] = useSaved<Omit<Wifi, "password">>("network", { ssid: "", security: "WPA", hidden: false });
  // Like every password in DevKit, never saved.
  const [password, setPassword] = useState("");
  const wifi: Wifi = { ...network, password };
  const [level, setLevel] = useSaved<Level>("level", "M", { valid: (v) => ["L", "M", "Q", "H"].includes(v as string) });
  const [error, setError] = useState<string | null>(null);
  const content = kind === "wifi" ? (wifi.ssid ? wifiText(wifi) : "") : text;
  const r = useAsync(() => (content ? engine().then((m) => m.qrSvg(content, level, 4)) : null), [content, level], 100);
  const svg = content ? (r.value ?? "") : "";

  const save = async (type: "svg" | "png") => {
    try {
      if (type === "svg") await saveBytes("qr-code.svg", svg, "image/svg+xml");
      else await saveBytes("qr-code.png", await svgToPng(svg, Math.max(1, Math.ceil(1024 / svgSize(svg).width)), "#ffffff"), "image/png");
      setError(null);
    } catch (e) {
      setError(`Couldn't save: ${(e as Error).message ?? e}`);
    }
  };

  return (
    <>
      <ToolBar
        end={
          <>
            <Button size="sm" icon={ImageDown} disabled={!svg} onClick={() => void save("svg")}>
              SVG…
            </Button>
            <Button size="sm" icon={ImageDown} disabled={!svg} onClick={() => void save("png")}>
              PNG…
            </Button>
          </>
        }
      >
        <Segmented<Kind>
          label="Content"
          size="sm"
          value={kind}
          onChange={setKind}
          options={[
            { value: "text", label: "Text or link" },
            { value: "wifi", label: "Wi-Fi" },
          ]}
        />
        <Segmented<Level>
          label="Error correction"
          size="sm"
          value={level}
          onChange={setLevel}
          options={[
            { value: "L", label: "L", hint: "Readable with 7% damaged" },
            { value: "M", label: "M", hint: "Readable with 15% damaged" },
            { value: "Q", label: "Q", hint: "Readable with 25% damaged" },
            { value: "H", label: "H", hint: "Readable with 30% damaged, room for a logo" },
          ]}
        />
      </ToolBar>
      {(error ?? r.error) && <Notice>{error ?? (/amount of data/.test(r.error!) ? "This is too long for one QR code. Shorten it or lower the error correction." : r.error)}</Notice>}
      <Split>
        {kind === "text" ? (
          <EditorPane title="Text" value={text} onChange={setText} placeholder="https://…" wrap lineNumbers={false} autoFocus />
        ) : (
          <Panel title="Wi-Fi network" bodyClassName="p-4 flex flex-col gap-4 overflow-auto">
            <Field label="Name (SSID)">
              <TextInput value={wifi.ssid} onChange={(e) => setNetwork({ ...network, ssid: e.target.value })} />
            </Field>
            <div className="flex">
              <Segmented<Wifi["security"]>
                label="Security"
                value={wifi.security}
                onChange={(security) => setNetwork({ ...network, security })}
                options={[
                  { value: "WPA", label: "WPA / WPA3" },
                  { value: "WEP", label: "WEP" },
                  { value: "nopass", label: "Open" },
                ]}
              />
            </div>
            {wifi.security !== "nopass" && (
              <Field label="Password">
                <TextInput mono value={wifi.password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
            )}
            <div className="flex items-center gap-3">
              <Switch label="Hidden network" checked={wifi.hidden} onChange={(hidden) => setNetwork({ ...network, hidden })} />
              <span>Hidden network</span>
            </div>
          </Panel>
        )}
        <Panel title="QR code" icon={QrCode} meta={svg ? `${content.length.toLocaleString()} characters` : undefined}>
          {svg ? (
            // Always black on white: many readers can't read an inverted code.
            <div className="h-full grid place-items-center p-6 bg-[#ffffff]">
              <img src={`data:image/svg+xml,${encodeURIComponent(svg)}`} alt="QR code" className="w-full h-full max-w-96 max-h-96 object-contain [image-rendering:pixelated]" />
            </div>
          ) : (
            <EmptyState icon={QrCode} title="Your code shows here" />
          )}
        </Panel>
      </Split>
    </>
  );
}

async function decode(file: ImageFile): Promise<string> {
  const url = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: file.mime }));
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error(`${file.name} can't be read as an image.`));
      img.src = url;
    });
    const { readQr } = await engine();
    const canvas = document.createElement("canvas");
    const w = img.naturalWidth || 600;
    const h = img.naturalHeight || 600;
    for (const s of scales(w, h)) {
      canvas.width = Math.max(1, Math.round(w * s));
      canvas.height = Math.max(1, Math.round(h * s));
      const g = canvas.getContext("2d", { willReadFrequently: true })!;
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      const text = readQr(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      if (text !== null) return text;
    }
    throw new Error(`No QR code found in ${file.name}. Crop closer to the code and try again.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Read() {
  const [file, setFile] = useState<ImageFile | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback((f: ImageFile) => {
    setFile(f);
    setText(null);
    decode(f).then(
      (t) => (setText(t), setError(null)),
      (e) => setError((e as Error).message),
    );
  }, []);
  const { dragging, dropProps } = useImageInput((files) => files[0] && load(files[0]), setError);
  const url = useBlobUrl(file?.bytes, file?.mime ?? "");
  const link = text === null ? null : linkIn(text);
  const open = () => void pickImages(false).then((f) => f[0] && load(f[0]), (e) => setError(String(e.message ?? e)));

  return (
    <>
      {error && <Notice>{error}</Notice>}
      <div {...dropProps} className={cx("flex-1 min-h-0 rounded-xl flex", dragging && "ring-2 ring-accent")}>
        {file ? (
          <Split>
            <Panel title="Picture" meta={file.name} actions={<Button size="sm" variant="ghost" icon={FolderOpen} onClick={open}>Open…</Button>}>
              <div className="h-full p-4 grid place-items-center overflow-hidden">{url && <img src={url} alt={file.name} className="max-w-full max-h-full object-contain" />}</div>
            </Panel>
            <Panel title="Content" icon={ScanLine} actions={<CopyButton text={text ?? ""} />} bodyClassName="p-4 overflow-auto">
              {text !== null && (
                <div className="flex flex-col items-start gap-4">
                  <p className="font-mono whitespace-pre-wrap break-all selectable">{text}</p>
                  {link && (
                    <Button icon={ExternalLink} onClick={() => void openExternal(link)}>
                      Open link
                    </Button>
                  )}
                </div>
              )}
            </Panel>
          </Split>
        ) : (
          <div className="flex-1 rounded-xl border-2 border-dashed border-line-strong">
            <EmptyState icon={ScanLine} title="Drop a picture with a QR code">
              <p>Or paste a screenshot ({shortcut("⌘V")}).</p>
              <Button className="mt-4" variant="primary" icon={FolderOpen} onClick={open}>
                Open image…
              </Button>
            </EmptyState>
          </div>
        )}
      </div>
    </>
  );
}

function QrTool() {
  const handoff = useHandoffText();
  const [mode, setMode] = useSaved<Mode>("mode", "create", { valid: (v) => v === "create" || v === "read", prefer: handoff ? "create" : undefined });
  return (
    <ToolPage>
      <div className="flex shrink-0">
        <Segmented<Mode>
          label="Mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "create", label: "Create", icon: QrCode },
            { value: "read", label: "Read", icon: ScanLine },
          ]}
        />
      </div>
      {mode === "create" ? <Create /> : <Read />}
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "qr-code",
  name: "QR Code",
  category: "Generators",
  description: "Make QR codes for text, links and Wi-Fi, or read one from a picture",
  icon: QrCode,
  keywords: ["qr", "qrcode", "barcode", "wifi", "scan", "read"],
  component: QrTool,
};
