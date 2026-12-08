// installer.js — v0.17 "Export installer (.zip)": packs the exported cursor
// into a ZIP together with install.inf / uninstall.inf and a short README,
// so a Windows user can right-click install.inf → "Install" (Windows-native;
// UAC prompts by itself when it copies into the system Cursors folder).
// Pure functions only: no state, no DOM — main.js hands in the encoded
// cursor bytes. The .inf files are plain readable text with no executable
// code; the scheme covers only the Arrow (main pointer) role.

// ---- minimal ZIP writer (STORE, no compression — no dependency) ----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// entries: [{ name (ASCII), data (Uint8Array) }] → ZIP bytes.
// Fixed DOS timestamp: ZIP needs one and the artwork carries no date.
function zipStore(entries) {
  const DOS_DATE = ((2026 - 1980) << 9) | (12 << 5) | 8;
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const n = enc.encode(name);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // version needed
    local.setUint16(8, 0, true); // method 0 = STORE
    local.setUint16(12, DOS_DATE, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, n.length, true);
    chunks.push(new Uint8Array(local.buffer), n, data);

    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(10, 0, true);
    c.setUint16(14, DOS_DATE, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true);
    c.setUint32(24, data.length, true);
    c.setUint16(28, n.length, true);
    c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), n);
    offset += 30 + n.length + data.length;
  }

  let centralSize = 0;
  for (const part of central) centralSize += part.length;
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  const out = new Uint8Array(offset + centralSize + 22);
  let p = 0;
  for (const part of [...chunks, ...central, new Uint8Array(end.buffer)]) {
    out.set(part, p);
    p += part.length;
  }
  return out;
}

// ---- .inf / README templates ----
// Scheme id stays ASCII (INF + registry safe); the user's project name only
// seasons it, it never breaks it.
function schemeId(projectName) {
  const sane = (projectName || "")
    .replace(/[^A-Za-z0-9 _-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 40);
  return "AniCur" + (sane ? "-" + sane : "");
}

// CRLF line endings: these files are read by Windows tools (setupapi, Notepad)
const CRLF = "\r\n";
function textBytes(text, bom) {
  const enc = new TextEncoder();
  const body = enc.encode(text.split("\n").join(CRLF));
  if (!bom) return body;
  const out = new Uint8Array(body.length + 3);
  out.set([0xef, 0xbb, 0xbf], 0); // BOM so Notepad shows the Chinese half right
  out.set(body, 3);
  return out;
}

function installInf(id, curFile) {
  // Schemes value = 15 comma-separated pointer roles (Arrow first);
  // only Arrow is set, the empty slots keep the system defaults.
  // ASCII only: setupapi reads BOM-less INFs as ANSI, so any non-ASCII
  // comment would turn to mojibake on most systems. Bilingual text lives
  // in README.txt (UTF-8 with BOM) instead.
  return `; ${id} - Windows cursor scheme installer.
; Right-click this file and choose "Install" (see README.txt).
; It copies the cursor into the system Cursors folder and registers a
; pointer scheme named "${id}" for the current user. No executable code.

[Version]
Signature="$CHICAGO$"

[DefaultInstall]
CopyFiles = Scheme.Cur
AddReg    = Scheme.Reg

[DestinationDirs]
Scheme.Cur = 10,"%CUR_DIR%"

[Scheme.Reg]
HKCU,"Control Panel\\Cursors\\Schemes","%SCHEME_NAME%",,"%10%\\%CUR_DIR%\\%CUR_FILE%,,,,,,,,,,,,,,"

[Scheme.Cur]
"${curFile}"

[Strings]
CUR_DIR     = "Cursors\\${id}"
SCHEME_NAME = "${id}"
CUR_FILE    = "${curFile}"
`;
}

function uninstallInf(id, curFile) {
  return `; ${id} - uninstaller. Right-click this file and choose "Install" to
; REMOVE the "${id}" pointer scheme and its file, and clear the Arrow
; override. If the scheme is currently applied, reopen Mouse settings ->
; Pointers and pick a default scheme once to refresh the pointer.

[Version]
Signature="$CHICAGO$"

[DefaultInstall]
DelReg   = Scheme.DelReg
DelFiles = Scheme.Cur

[DestinationDirs]
Scheme.Cur = 10,"%CUR_DIR%"

[Scheme.DelReg]
HKCU,"Control Panel\\Cursors\\Schemes","%SCHEME_NAME%"
HKCU,"Control Panel\\Cursors","Arrow"

[Scheme.Cur]
"${curFile}"

[Strings]
CUR_DIR     = "Cursors\\${id}"
SCHEME_NAME = "${id}"
CUR_FILE    = "${curFile}"
`;
}

function readmeTxt(id, curFile, isAni) {
  return `${id} — cursor installer package / 鼠标光标安装包
================================================================

Windows only. 仅适用于 Windows。

Files / 文件:
  ${curFile}      the cursor ${isAni ? "(animated .ani)" : "(static .cur)"} / 光标文件
  install.inf     installer / 安装脚本（纯文本，无可执行代码）
  uninstall.inf   remover / 卸载脚本

Install / 安装:
  1. Right-click install.inf and choose "Install". Windows may show a
     UAC prompt — confirm it.
     右键 install.inf，选择"安装"。出现系统权限提示时点"是"。
  2. Open Settings → Bluetooth & devices → Mouse → Additional mouse
     settings → Pointers, pick the "${id}" scheme, click Apply.
     打开 设置 → 蓝牙和其他设备 → 鼠标 → 其他鼠标设置 → 指针，
     在"方案"里选中"${id}"，点"应用"。

  Note: if you reopen the Pointers dialog later, the scheme box may show
  "(None)" — the "${id}" scheme is still in the drop-down list and can
  be re-picked at any time.
  注意：以后重新打开"指针"对话框时，"方案"可能显示为"（无）"——
  "${id}"方案仍在下拉列表里，随时可以重新选中。

Remove / 还原:
  Right-click uninstall.inf and choose "Install" — it removes the scheme
  and the cursor file. If the cursor is still showing, open the Pointers
  dialog again and apply a default Windows scheme once.
  右键 uninstall.inf 选择"安装"即可移除方案和文件。如果指针还没变回去，
  再到"指针"对话框里选一次 Windows 默认方案并应用。

  Note: removing resets the main (arrow) pointer to the Windows default.
  If you were using a different custom scheme before, re-pick it in
  Mouse settings -> Pointers afterwards.
  注意：还原会把主指针（箭头）重置为 Windows 默认；如果你之前用的是
  别的自定义方案，请在 鼠标设置→指针 里重新选回它。

  The remover deletes the cursor file but cannot delete its folder, so an
  empty folder C:\\Windows\\Cursors\\${id} is left behind. You may delete
  it manually if you like — it is empty and harmless.
  卸载只删除光标文件，无法删除文件夹本身，因此会留下一个空文件夹
  C:\\Windows\\Cursors\\${id}，可手动删除（它是空的，留着也无害）。

Made with AniCur (MOuse7).
`;
}

// cursorBytes: encoded .cur/.ani bytes; isAni picks the file name;
// projectName seasons the scheme id. Returns ZIP bytes for download.
export function buildInstallerZip(cursorBytes, isAni, projectName) {
  const id = schemeId(projectName);
  const curFile = isAni ? "cursor.ani" : "cursor.cur";
  return zipStore([
    { name: curFile, data: cursorBytes },
    { name: "install.inf", data: textBytes(installInf(id, curFile)) },
    { name: "uninstall.inf", data: textBytes(uninstallInf(id, curFile)) },
    { name: "README.txt", data: textBytes(readmeTxt(id, curFile, isAni), true) },
  ]);
}
