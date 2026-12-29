param(
  [Parameter(Mandatory = $true)][int]$ProcessId
)
# WebView2 print preview opens inside the app window (not as a separate top-level
# window). Find the Cancel button via UI Automation and close the preview.
# NOTE: Keep this file ASCII-only. Windows PowerShell 5.1 reads BOM-less .ps1 files
# with the system ANSI code page; non-ASCII literals would get garbled.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

$AE = [System.Windows.Automation.AutomationElement]
$TS = [System.Windows.Automation.TreeScope]
$procCond = New-Object System.Windows.Automation.PropertyCondition($AE::ProcessIdProperty, $ProcessId)

$main = $null
for ($i = 0; $i -lt 40 -and -not $main; $i++) {
  $wins = $AE::RootElement.FindAll($TS::Children, $procCond)
  foreach ($w in $wins) {
    if ($w.Current.Name -match 'Bask') { $main = $w; break }
  }
  if (-not $main) { Start-Sleep -Milliseconds 250 }
}
if (-not $main) { Write-Output 'ANA_PENCERE_YOK'; exit 1 }

$btn = $null
$deadline = (Get-Date).AddSeconds(20)
while ((Get-Date) -lt $deadline -and -not $btn) {
  $all = $main.FindAll($TS::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
  foreach ($e in $all) {
    if ($e.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button) {
      # Cancel / Iptal (with Turkish dotted capital I, U+0130)
      if ($e.Current.Name -match '^(?:\u0130ptal|Iptal|Cancel)$') { $btn = $e; break }
    }
  }
  if (-not $btn) { Start-Sleep -Milliseconds 300 }
}
if (-not $btn) { Write-Output 'YAZDIRMA_PENCERESI_YOK'; exit 1 }
$btn.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
Write-Output 'yazdir-tamam'
