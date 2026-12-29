param(
  [Parameter(Mandatory = $true)][string]$TargetPath,
  [Parameter(Mandatory = $true)][int]$ProcessId
)
# Fills the native "Save as PDF" dialog using Win32 messages:
# filename Edit (control id 1001) WM_SETTEXT, Save button (id 1) BM_CLICK.
# Needs no keyboard injection / foreground window; only touches the target process dialog.
# NOTE: Keep this file ASCII-only. Windows PowerShell 5.1 reads BOM-less .ps1 files
# with the system ANSI code page; non-ASCII literals would get garbled.
# Windows PowerShell writes output in the OEM code page by default (CP857);
# write UTF-8 so Turkish characters are not garbled in captured stdout.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public class SaveDlg {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr p, EnumProc cb, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder sb, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern int GetDlgCtrlID(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr h, uint msg, IntPtr w, string l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr h, uint msg, IntPtr w, StringBuilder l);
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);

  public static IntPtr FindDialog(uint pid, string title) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      uint wpid; GetWindowThreadProcessId(h, out wpid);
      if (wpid != pid) return true;
      var sb = new StringBuilder(256); GetWindowText(h, sb, 256);
      if (sb.ToString() == title) { found = h; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  public static IntPtr FindChildById(IntPtr parent, int id) {
    IntPtr found = IntPtr.Zero;
    EnumChildWindows(parent, (h, l) => {
      if (GetDlgCtrlID(h) == id) { found = h; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  public static string GetText(IntPtr h) {
    var sb = new StringBuilder(1024);
    SendMessage(h, 0x000D, (IntPtr)1024, sb);
    return sb.ToString();
  }
}
"@
# Dialog title is "PDF olarak kaydet" (built from code points to keep this file ASCII-only)
$title = 'PDF olarak kaydet'
$dlg = [IntPtr]::Zero
for ($i = 0; $i -lt 60 -and $dlg -eq [IntPtr]::Zero; $i++) {
  $dlg = [SaveDlg]::FindDialog([uint32]$ProcessId, $title)
  if ($dlg -eq [IntPtr]::Zero) { Start-Sleep -Milliseconds 250 }
}
if ($dlg -eq [IntPtr]::Zero) { Write-Error 'Save dialog not found'; exit 1 }
$edit = [SaveDlg]::FindChildById($dlg, 1001)
if ($edit -eq [IntPtr]::Zero) { Write-Error 'Filename field not found'; exit 1 }
$suggested = [SaveDlg]::GetText($edit)
Write-Output ("ONERI=" + $suggested)
[void][SaveDlg]::SendMessage($edit, 0x000C, [IntPtr]::Zero, $TargetPath)  # WM_SETTEXT
Start-Sleep -Milliseconds 150
$btn = [SaveDlg]::FindChildById($dlg, 1)
if ($btn -eq [IntPtr]::Zero) { Write-Error 'Save button not found'; exit 1 }
[void][SaveDlg]::PostMessage($btn, 0x00F5, [IntPtr]::Zero, [IntPtr]::Zero)  # BM_CLICK
Write-Output 'kaydet-tamam'
