import { useState } from "react";
import { BadgeCheck, BadgeX, KeySquare, PenLine, RefreshCw, ShieldCheck } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, EditorPane, EmptyState, Notice, Panel, Segmented, Select, Split, Toggle, ToolBar, ToolPage } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useAsync } from "../../lib/useAsync";
import { decodeJwt } from "../jwt-decode/logic";
import { ALGORITHMS, isAlg, newKey, signJwt, usesSecret, verifyJwt, type Alg } from "./logic";

type Mode = "sign" | "verify";
const PAYLOAD = () => `{\n  "sub": "42",\n  "name": "Lan",\n  "iat": ${Math.floor(Date.now() / 1000)},\n  "exp": ${Math.floor(Date.now() / 1000) + 3600}\n}`;

function JwtSign() {
  const [mode, setMode] = useSaved<Mode>("mode", "sign", { valid: (v) => v === "sign" || v === "verify" });
  const [alg, setAlg] = useSaved<Alg>("alg", "HS256", { valid: isAlg });
  const [payload, setPayload] = useSaved("payload", PAYLOAD);
  const [base64, setBase64] = useSaved("secretBase64", false);
  const [token, setToken] = useSaved("token", "");
  // Keys and secrets are never stored.
  const [signKey, setSignKey] = useState("");
  const [verifyKey, setVerifyKey] = useState("");
  const [error, setError] = useState<string | null>(null);

  const signed = useAsync(() => (mode === "sign" && signKey ? signJwt(alg, payload, signKey, base64) : null), [mode, alg, payload, signKey, base64]);
  const checked = useAsync(() => (mode === "verify" && token.trim() && verifyKey ? verifyJwt(token, verifyKey, base64) : null), [mode, token, verifyKey, base64]);
  const decoded = mode === "verify" && token.trim() ? decodeJwt(token) : null;
  const tokenAlg = decoded?.ok ? (decoded.header as Record<string, unknown>).alg : undefined;
  const secret = mode === "sign" ? usesSecret(alg) : !isAlg(tokenAlg) || usesSecret(tokenAlg);
  const problem = error ?? (mode === "sign" ? signed.error : checked.error);

  const generate = () =>
    newKey(alg).then(
      (k) => {
        setSignKey(k.sign);
        setVerifyKey(k.verify);
        setBase64(false);
        setError(null);
      },
      (e) => setError((e as Error).message),
    );

  return (
    <ToolPage>
      <ToolBar>
        <Segmented<Mode>
          label="Mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "sign", label: "Create", icon: PenLine },
            { value: "verify", label: "Verify", icon: ShieldCheck },
          ]}
        />
        {mode === "sign" && (
          <>
            <Select aria-label="Algorithm" value={alg} onChange={(e) => setAlg(e.target.value as Alg)}>
              {ALGORITHMS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </Select>
            <Button icon={RefreshCw} onClick={() => void generate()}>
              {usesSecret(alg) ? "New secret" : "New key pair"}
            </Button>
          </>
        )}
        {secret && (
          <Toggle on={base64} onToggle={() => setBase64((v) => !v)} title="The secret is written in Base64">
            Base64 secret
          </Toggle>
        )}
        <span className="text-sm text-fg-faint">Keys stay on this device and are not stored</span>
      </ToolBar>
      {problem && <Notice>{problem}</Notice>}
      {mode === "sign" ? (
        <Split className="min-[720px]:grid-rows-2">
          <EditorPane title="Payload" value={payload} onChange={setPayload} lang="json" autoFocus />
          <EditorPane
            title="Token"
            value={problem ? "" : (signed.value ?? "")}
            readOnly
            wrap
            lineNumbers={false}
            className="min-[720px]:row-span-2"
            status={signed.value && !problem ? { kind: "ok", text: `Signed with ${alg}` } : { kind: "idle", text: signKey ? "Fix the problem above" : `Enter the ${secret ? "secret" : "private key"}` }}
          />
          <EditorPane title={secret ? "Secret" : "Private key"} value={signKey} onChange={setSignKey} wrap lineNumbers={false} placeholder={secret ? "The shared secret" : "-----BEGIN PRIVATE KEY----- or a JWK"} />
        </Split>
      ) : (
        <Split className="min-[720px]:grid-rows-2">
          <EditorPane title="Token" value={token} onChange={setToken} wrap lineNumbers={false} placeholder="eyJhbGciOi…" autoFocus />
          <Panel title="Result" icon={KeySquare}>
            {checked.value && !problem ? (
              <EmptyState icon={checked.value.valid ? BadgeCheck : BadgeX} title={checked.value.valid ? "The signature is valid" : "The signature doesn't match"}>
                {checked.value.valid ? `${checked.value.alg}, and nothing was changed since it was signed.` : `The key is a different one, or the token was changed (${checked.value.alg}).`}
              </EmptyState>
            ) : (
              <EmptyState icon={KeySquare} title="Paste a token and its key" />
            )}
          </Panel>
          <EditorPane title={secret ? "Secret" : "Public key"} value={verifyKey} onChange={setVerifyKey} wrap lineNumbers={false} placeholder={secret ? "The shared secret" : "-----BEGIN PUBLIC KEY----- or a JWK"} />
          <EditorPane title="Payload" value={decoded?.ok ? JSON.stringify(decoded.payload, null, 2) : ""} readOnly lang="json" />
        </Split>
      )}
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "jwt-sign",
  name: "JWT Signer",
  category: "Encoders",
  description: "Create signed JSON Web Tokens and verify signatures",
  icon: KeySquare,
  keywords: ["jwt", "sign", "verify", "signature", "hs256", "rs256", "es256", "token", "secret", "jwk", "pem"],
  component: JwtSign,
};
