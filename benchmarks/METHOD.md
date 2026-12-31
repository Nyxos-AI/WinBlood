# How to reproduce the measurements

The [results](README.md) come from offline Windows 11 guests in English (US), each with four virtual processors, 4 GiB fixed RAM and a 1920 × 1080 desktop at 96 DPI. [Environment](results/environment.json) lists the app versions and build inputs.

## Run

Set up the [lab](../tools/lab/README.md) and set `WINBLOOD_LAB` to its root. Use Windows PowerShell with Hyper-V access. Keep the host quiet and run the commands from the repository root.

```powershell
.\wb.ps1 compare -All
.\wb.ps1 bench -Pairs 20
.\wb.ps1 bench explorer -Files 10000 -Pairs 20
.\wb.ps1 bench explorer -Files 100000 -Pairs 20
.\wb.ps1 bench -Startup -Pairs 20
.\wb.ps1 compare search -Lab "$env:WINBLOOD_LAB\WinBlood-Insider"
.\wb.ps1 bench search -Lab "$env:WINBLOOD_LAB\WinBlood-Insider" -Pairs 20
.\wb.ps1 bench -System -Pairs 20
```

The defaults are 10 pairs, 100 files and seed 42. Each pair runs the same task on both programs. Pair 0 warms up both and stays in the raw data. The seed balances which program goes first. A failed warm-up, error, wrong result or missing sample invalidates the entire series. Fix the cause and repeat it from pair 0. Keep all samples from each complete series, including outliers.

To check one series and save its median, median absolute deviation and p95 (from 20 pairs), pass the measured pair count and the file path.

```powershell
.\benchmarks\Report.ps1 -Path .\benchmarks\results\stable\notepad.jsonl -Pairs 20 -Summary summary.json
```

## App measurements

| App | Start and finish |
| --- | --- |
| Calculator | Enter to `393` for `123+45*6` in scientific mode |
| Camera | Settings click to enabled Back button |
| Clock | Start to first changed stopwatch reading |
| Explorer | Enter to first painted file rows. Record the count separately and check every selected path. |
| Media Player | +30 s while paused at 30 s to the frame at 60 s (±0.4 s). Verify position and pause. |
| Notepad | Ctrl+S to a complete 64 KiB file. Check every byte. |
| Photos | Zoom from 100% to the painted edge at 110%. Check the control value. |
| Search | First key to enabled equals button in Windows Calculator, including Enter |
| Insider Search | First key to full query and enabled first match. Wait 500 ms outside timing and verify Enter launches Calculator. |
| Snipping Tool | Video click to changed capture command |
| Sound Recorder | Confirm import to complete WAV copy and return to app. Check bytes and list entry. |

Explorer samples three bands of pixels to avoid reading the entire accessibility tree. Video frames carry a visible number encoded in stripes. `open_us` records the first moving frame or the first painted photo after resizing. `count_us` records Explorer’s final count. Unused fields are zero.

`-Startup` measures repeated starts on a running desktop. Timing begins at Enter in Run and ends at the first visible, enabled target control. A follow-up interaction checks readiness. `foreground_us` tracks the window and `close_us` ends when it hides.

Each sample records the last unsuccessful probe (`last_pending_us`, zero if none) and the first successful one (`us`), both in microseconds. Overlapping median intervals make the result **unclear**. The interval includes scheduling and observation time.

CPU, [memory](https://learn.microsoft.com/en-us/windows/win32/api/psapi/ns-psapi-process_memory_counters_ex) and [I/O](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-io_counters) cover the UI process alone. For Windows Explorer, that process also hosts the desktop. Startup samples one idle second beginning 1.5 s after readiness. Other runs sample the action. I/O includes cached transfers and peak working set covers the process lifetime.

## Whole system

`-System` restores the Installation guest for each side, alternating the order between pairs. One side installs all eleven WinBlood apps. Windows Search runs in both configurations.

1. Wait 45 s. Write 300 documents and query the active index every 200 ms until all 100 files with the shared word appear. Edit one file and wait for its unique word. Timing starts at the last write and includes launching the query tool.
2. Wait 15 s and sample idle for 30 s. Use Run to calculate, edit and save, open a folder and zoom a photo. Timing includes launch, input and verification.
3. Wait 5 s and sample for 30 s with the four apps open. Close them, wait 5 s and sample for 15 s.
4. Search by name and content through the matching row and count. Verify all paths. Reverse the sort and copy 300 files. Compare every byte.
5. Time Task Manager from Enter to the foreground window. OCR checks Calculator appears and disappears. The refresh interval excludes the final OCR pass.

Each row in [system.jsonl](results/system.jsonl) represents one restored desktop. Fixed windows sample every second including both endpoints. Take the median per window, then across runs. RAM is physical total minus available. CPU is busy time over total time. Disk I/O uses changes in the guest’s physical disk counters. [Logical file sizes](results/storage.json) exclude the Windows search catalog.

## Verify the inputs

Each run saves `machine.json`, `settings.json` and `versions.json` alongside the raw samples. Use the revision in [environment.json](results/environment.json) to check out the measured code.

[SourceSHA256](../tests/Build.ps1) covers `workspace.blood` and all Blood, ICO and SVG files under `apps`, `pkg`, `internal` and `tests/fixtures`. Sort relative paths with forward slashes in ordinal order. For each file, write its uppercase SHA-256, two spaces and the path. Hash the UTF-8 lines joined by LF without a trailing newline.
