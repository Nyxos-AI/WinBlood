# Windows 11 benchmarks

With all eleven WinBlood apps installed, the four-app workload took **4.41 s** versus **9.10 s** on stock Windows and used **68% less CPU time**. WinBlood was ready sooner and used less private memory in all **180 app starts**.

WinBlood 0.1.0 · December 31, 2026 · English (US) · 4 vCPUs · 4 GiB RAM

[Method](METHOD.md) · [Raw samples](results/) · [Environment](results/environment.json)

Check all 460 pairs and print the results with [Blood](../CONTRIBUTING.md#build) and Windows PowerShell. No VM or WinBlood installation required.

```powershell
.\benchmarks\Report.ps1
```

Each row shows medians from 20 pairs. Negative changes mean less time. **Unclear** means the measurement intervals overlap.

## Whole system

Starting from the same desktop, we calculated 7 + 5, edited and saved a 1 MiB file, opened a folder with 300 files and zoomed a PNG. WinBlood finished first in all 20 pairs. The 95th percentile was 4.46 s versus 9.77 s on Windows.

| Workload | Windows | With WinBlood |
| --- | ---: | ---: |
| Elapsed time (s) | 9.10 | 4.41 |
| CPU time (s) | 18.11 | 5.84 |
| Disk read (MiB) | 286.60 | 67.21 |
| Disk written (MiB) | 18.86 | 2.84 |

| First minutes after installation | Windows RAM (MiB) | With WinBlood (MiB) | Windows CPU | With WinBlood CPU |
| --- | ---: | ---: | ---: | ---: |
| Idle | 2860.95 | 2909.42 | 0.29% | 0.21% |
| Four apps open | 2879.12 | 2958.06 | 0.92% | 0.33% |
| After closing | 2692.37 | 2908.58 | 0.64% | 0.17% |

The installer was 6.37 MiB. [Installed programs](results/storage.json) used 24.79 MiB, the name index 18.61 MiB and the document index 1.28 MiB.

## App starts

From Enter in **Run** to a visible, enabled control on a running desktop. Memory covers the UI process alone. **Hide** ends when the window disappears. Paired columns show Windows first.

| App | Windows ms | WinBlood ms | Change | Private MiB | Hide ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Calculator | 476.58 | 78.89 | -83.4% | 25.0 / 5.1 | 19.7 / 10.5 |
| Camera | 465.76 | 115.57 | -75.2% | 32.5 / 9.9 | 12.4 / 23.9 |
| Clock | 542.06 | 79.11 | -85.4% | 28.2 / 8.6 | 14.0 / 9.1 |
| File Explorer | 1032.35 | 114.81 | -88.9% | 58.2 / 23.9 | 2.6 / 2.7 |
| Media Player | 988.56 | 87.34 | -91.2% | 36.2 / 11.1 | 40.6 / 43.3 |
| Notepad | 328.00 | 83.67 | -74.5% | 36.6 / 10.0 | 4.0 / 8.9 |
| Photos | 513.73 | 92.60 | -82.0% | 58.9 / 14.5 | 1.1 / 31.7 |
| Snipping Tool | 387.10 | 75.16 | -80.6% | 29.4 / 4.8 | 5.7 / 31.0 |
| Sound Recorder | 413.42 | 146.13 | -64.7% | 25.6 / 6.9 | 62.5 / 54.1 |

Search stays resident. The system run measures Task Manager separately.

## Search, files and Task Manager

| Task | Windows ms | WinBlood ms | Change |
| --- | ---: | ---: | ---: |
| Index 100 matches in 300 files | 2230.57 | 215.43 | -90.3% |
| Reindex one edit | 328.13 | 281.00 | Unclear |
| Find 300 paths | 1384.60 | 185.50 | -86.6% |
| Find a content match | 1051.27 | 87.28 | -91.7% |
| Sort 300 names | 193.66 | 41.52 | Unclear |
| Copy 300 files | 1934.78 | 2428.18 | +25.5% |
| Task Manager in foreground | 651.60 | 353.06 | -45.8% |

Both searches checked every path. Task Manager used 15.46 MiB versus 51.65 MiB of private memory and 15.63 ms versus 132.81 ms of CPU time over five seconds. The process refresh intervals overlapped.

## App actions

The p95 is the 19th of 20 sorted times. All samples are included.

| Task | Windows ms | WinBlood ms | Change | p95 ms, Windows / WinBlood |
| --- | ---: | ---: | ---: | ---: |
| Calculator scientific result | 4.38 | 1.56 | Unclear | 4.74 / 2.06 |
| Camera settings | 866.97 | 16.63 | -98.1% | 891.97 / 32.23 |
| First stopwatch tick | 31.94 | 46.11 | +44.4% | 49.05 / 47.35 |
| First rows, 100 files | 157.28 | 61.85 | -60.7% | 172.90 / 62.81 |
| First rows, 10,000 files | 220.35 | 78.19 | -64.5% | 250.96 / 94.02 |
| First rows, 100,000 files | 497.68 | 249.56 | -49.9% | 522.09 / 267.60 |
| Skip 30 s in paused video | 55.63 | 45.28 | Unclear | 69.12 / 76.26 |
| Save 64 KiB | 2.99 | 1.69 | Unclear | 3.32 / 3.14 |
| Zoom to 110% | 202.87 | 45.39 | -77.6% | 204.79 / 76.39 |
| Search and open Calculator | 658.76 | 536.74 | -18.5% | 681.83 / 553.10 |
| Snipping Tool video mode | 20.64 | 23.14 | +12.1% | 35.79 / 38.32 |
| Import WAV | 153.43 | 55.91 | -63.6% | 162.47 / 59.70 |
| Insider Search, first match | 33.89 | 18.07 | Unclear | 36.27 / 22.14 |

Both Search tests repeat one query. Only the Stable timing includes launching Calculator. Camera and Sound Recorder ran without capture devices.

The [desktop checks](results/checks.json) matched all 61 observations on Stable and both on Insider.
