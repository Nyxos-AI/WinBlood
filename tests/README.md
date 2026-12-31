# Tests

Run commands from the repository root in Windows PowerShell with [Blood and Git](../CONTRIBUTING.md#build).

```powershell
.\wb.ps1 test                      # changes since HEAD, including new files
.\wb.ps1 test -Base main -List     # preview the selection
.\wb.ps1 test explorer.order       # one behavior
.\wb.ps1 test -All                 # full suite
```

A package change also selects its consumers. Indexer changes include Explorer and Search. Deleted or unfamiliar paths select everything. Markdown changes are ignored.

## Desktop checks

Set `WINBLOOD_LAB` to the [Hyper-V lab](../tools/lab/README.md) root. Start with the guest offline and powered off.

```powershell
$lab = $env:WINBLOOD_LAB
.\wb.ps1 test explorer -Lab $lab   # WinBlood against saved values
.\wb.ps1 compare explorer          # also check the Windows original
.\wb.ps1 compare -All
.\wb.ps1 compare search -Lab "$lab\WinBlood-Insider"
.\wb.ps1 reference clock           # capture Windows values for review
```

Each side starts at the `Clean` checkpoint. The lab resets and stops the guest afterwards. The terminal prints differences and the results directory with observations, logs and screenshots of failures.

| Local test | Desktop interaction |
| --- | --- |
| `calculator.arithmetic` | Percent, repeated equals, scientific mode, error recovery |
| `camera.device` | Missing camera, help and settings |
| `clock.stopwatch` | Start, lap, pause and reset |
| `explorer.order` | Sort, navigate, select, rename, copy and find 300 files |
| `mediaplayer.seek` | Play, pause, skip, drag the timeline and reopen |
| `notepad.edit` | Paste, undo, redo and verify saved bytes |
| `photos.zoom` | Open, read metadata, zoom and restore |
| `search.launch` | Open Calculator by name, then check Win+S and Win+Q in WinBlood |
| `snippingtool.mode` | Switch between screenshot and recording |
| `soundrecorder.import` | Missing microphone and WAV import |
| `taskmgr.processes` | Find Calculator in the process list and watch it close |

[References](references/) pin the Windows build, language and app version. Review the output of `reference` before replacing a baseline. Keep English references in `references/` and Search preview results in [`references/insider/`](references/insider/). For other languages, add [UI labels](ui/) and matching `references/<locale>/<app>.json`.

### Repeat a WinBlood check

```powershell
.\tools\lab\Lab.ps1 Reset Stable $lab
.\wb.ps1 test explorer -Reuse      # repeat after edits
.\tools\lab\Lab.ps1 Stop Stable $lab
```

`-Reuse` resets the working directory and local app data path. Other guest state can carry over.

### Cloud files

Build with `.\wb.ps1 build fixtures`. Copy `build\fixtures.exe` to a writable NTFS folder outside the user profile in an isolated Windows 11 guest. Run `.\fixtures.exe --cloud` there. A local provider serves two files. Both names must be searchable before either download. Only explicit reads should fetch content, once per file.

For timings and resource use, see [benchmarks](../benchmarks/README.md).
