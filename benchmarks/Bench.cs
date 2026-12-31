using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;
using Microsoft.Win32.SafeHandles;

partial class Scenario
{
    [StructLayout(LayoutKind.Sequential)]
    struct IoCounters { public ulong reads, writes, other, readBytes, writtenBytes, otherBytes; }

    [DllImport("kernel32.dll")]
    static extern bool GetProcessIoCounters(IntPtr process, out IoCounters counters);

    // A one-millisecond Thread.Sleep can take a full scheduler tick. Use a
    // private waitable timer and record the time of the last negative probe.
    [DllImport("kernel32.dll")]
    static extern SafeWaitHandle CreateWaitableTimerExW(IntPtr attributes, IntPtr name, uint flags, uint access);
    [DllImport("kernel32.dll")]
    static extern bool SetWaitableTimer(SafeWaitHandle timer, ref long due, int period, IntPtr callback, IntPtr arg, bool resume);
    [DllImport("kernel32.dll")]
    static extern uint WaitForSingleObject(SafeWaitHandle handle, uint timeout);

    static void PollDelay(SafeWaitHandle timer)
    {
        long due = -TimeSpan.TicksPerMillisecond;
        if (!SetWaitableTimer(timer, ref due, 0, IntPtr.Zero, IntPtr.Zero, false) || WaitForSingleObject(timer, 1000) != 0)
            throw new InvalidOperationException("Sampling timer");
    }

    string action = "", result = "", processName = "";
    readonly Stopwatch watch = new Stopwatch();
    long microseconds, pending, cpu, before, after, foreground, idle;
    long workingSet, peakWorkingSet, closeUs, closePending, openUs, countUs;
    int frame;
    ulong read, written;

    void Act(string name, AutomationElement owner, Action input, Func<bool> ready, IntPtr dialog = default(IntPtr))
    {
        if (settings.Mode != "bench" || settings.Startup) {
            input();
            Wait(name, ready);
            return;
        }
        action = name;
        // Identical settling interval outside every timed task.
        Thread.Sleep(250);
        if ((dialog == IntPtr.Zero ? window : dialog) != GetForegroundWindow()) throw new InvalidOperationException("Lost foreground");
        if (ready()) throw new InvalidDataException("End condition met before input: " + action);
        CountProcess(owner, () => TimeAction(input, ready));
    }

    void CountProcess(AutomationElement owner, Action task)
    {
        using (var p = Process.GetProcessById(owner.Current.ProcessId)) {
            processName = p.ProcessName;
            if (microsoft == processName.StartsWith("wb-") || (!microsoft && processName != "wb-" + app))
                throw new InvalidDataException("Unexpected process " + processName);
            before = p.PrivateMemorySize64;
            IoCounters start, end;
            if (!GetProcessIoCounters(p.Handle, out start)) throw new InvalidOperationException("Process counters");
            var used = p.TotalProcessorTime;
            task();
            p.Refresh();
            cpu = (p.TotalProcessorTime - used).Ticks / 10;
            if (!GetProcessIoCounters(p.Handle, out end)) throw new InvalidOperationException("Process counters");
            read = end.readBytes - start.readBytes;
            written = end.writtenBytes - start.writtenBytes;
            after = p.PrivateMemorySize64;
            workingSet = p.WorkingSet64;
            peakWorkingSet = p.PeakWorkingSet64;
        }
    }

    void TimeAction(Action input, Func<bool> ready)
    {
        Measure(input, ready, out microseconds, out pending);
        if (window != GetForegroundWindow()) throw new InvalidOperationException("Lost foreground");
    }

    void Measure(Action input, Func<bool> ready, out long elapsed, out long lastPending)
    {
        long negative = 0;
        const uint highResolution = 2, synchronize = 0x100000, modifyTimer = 2;
        using (var timer = CreateWaitableTimerExW(IntPtr.Zero, IntPtr.Zero, highResolution, synchronize | modifyTimer)) {
            if (timer.IsInvalid) throw new InvalidOperationException("High resolution timer unavailable");
            watch.Restart();
            try {
                input();
                Wait(action, () => {
                    long startOfProbe = watch.Elapsed.Ticks;
                    if (ready()) return true;
                    negative = startOfProbe / 10;
                    return false;
                }, 15000, pause: () => PollDelay(timer));
            } finally {
                watch.Stop();
                elapsed = watch.Elapsed.Ticks / 10;
                lastPending = negative;
            }
        }
    }

    void CalculateResult()
    {
        Launch();
        Control("Header");
        Scientific();
        Formula("123+45*6");
        Wait("Last operand", () => Display() == "6");
        var expectedResult = (string)expected["scientific.123+45*6="];
        var display = Control("CalculatorResults");
        Act("scientific-equals", display, () => Key(Keys.Enter), () => (result = Display(display)) == expectedResult);
        See("scientific.123+45*6=", Display());
    }

    static string[] files;
    const string Folder = @"Bench\Batch";

    static void MakeFolder()
    {
        var path = Directory.CreateDirectory(Folder).FullName;
        files = Enumerable.Range(1, settings.Files).Select(i => path + @"\file" + i.ToString("D6") + ".txt").ToArray();
        foreach (var file in files.Reverse()) File.WriteAllText(file, "sample");
    }

    // The parent contains a single folder. Look for file names below its row
    // in the new view without walking the accessibility tree during timing.
    static bool NamesVisible(System.Windows.Rect area)
    {
        using (var b = Pixels(area)) {
            for (int band = 0; band < 3; band++) {
                int ink = 0;
                for (int y = band * b.Height / 3; y < (band + 1) * b.Height / 3 && ink < 30; y += 2) {
                    int background = b.GetPixel(b.Width - 1, y).G;
                    for (int x = 0; x < b.Width; x += 2)
                        if (Math.Abs(b.GetPixel(x, y).G - background) > 90) ink++;
                }
                if (ink < 30) return false;
            }
            return true;
        }
    }

    void Navigate()
    {
        Launch(Path.GetFullPath("Bench"));
        Rows(1);
        // Create the dataset once while the parent is foreground, before warm-up.
        if (files == null) MakeFolder();
        var row = SelectFirst();
        var names = new System.Windows.Rect(row.X, row.Bottom, Math.Min(row.Width, 5 * row.Height), 6 * row.Height);
        // The previous window's closing animation can outlive its handle.
        Wait("Empty space below the folder", () => !NamesVisible(names));
        var navigation = new Stopwatch();
        Act("first-rows-" + settings.Files, Items(), () => { navigation.Start(); Key(Keys.Enter); },
            () => Title(window).Contains("Batch") && NamesVisible(names));
        var culture = CultureInfo.GetCultureInfo(guest.Language);
        Named(string.Format(culture, ui["items"], files.Length));
        countUs = navigation.Elapsed.Ticks / 10;
        Wait("First file", () => {
            var first = FirstItem();
            return first != null && !first.Current.IsOffscreen && first.Current.Name == "file000001";
        });
        // Verify even virtualized rows. Remove our own selection before closing the
        // source window, while its delayed clipboard data can still be rendered.
        Key(Keys.ControlKey, Keys.A);
        Named(string.Format(culture, ui["selected"], files.Length));
        Key(Keys.ControlKey, Keys.C);
        string[] selected = null;
        Wait("Copy file list", () => (selected = CopiedFiles()) != null, 60000, 50);
        Wait("Release file list", () => { Clipboard.Clear(); return true; }, 15000, 100);
        result = selected.Length.ToString();
        if (selected.Length != files.Length || !new HashSet<string>(files, StringComparer.OrdinalIgnoreCase).SetEquals(selected))
            throw new InvalidDataException("Incorrect folder contents");
    }

    void SeekVideo()
    {
        Movie();
        Key(Keys.Space);
        Control(Play);
        Click(ProgressTrack(), 1.0 / 3);
        var bounds = root.Current.BoundingRectangle;
        int from = (int)expected["seek.seconds"], to = (int)expected["forward.seconds"];
        Wait("Start frame", () => Math.Abs(Frame(bounds) - from * 10) <= 4 && Math.Abs(Seconds() - from) < 0.5);
        Move(Target(Skip));
        var button = Control(Skip);
        Act("paused-skip-30s", button, () => { Mouse(true); Mouse(false); }, () => Math.Abs(Frame(bounds) - to * 10) <= 4);
        frame = Frame(bounds);
        result = to.ToString();
        Thread.Sleep(350);
        if (Math.Abs(Seconds() - to) >= 0.5 || Math.Abs(frame - to * 10) > 4 || Frame(bounds) != frame ||
            !Control(Play).Current.IsEnabled)
            throw new InvalidDataException("Wrong picture, position or playback state");
    }

    void SaveText()
    {
        var path = Path.GetFullPath("Writing.txt");
        File.WriteAllText(path, "old");
        Launch(path);
        var editor = Named(ui["editor"]);
        var value = (ValuePattern)editor.GetCurrentPattern(ValuePattern.Pattern);
        Wait("Initial text", () => value.Current.Value == "old" && editor.Current.HasKeyboardFocus);
        var block = string.Concat(Enumerable.Repeat("0123456789abcd\r\n", 4096));
        Clipboard.SetText(block);
        Key(Keys.ControlKey, Keys.A);
        Key(Keys.ControlKey, Keys.V);
        Wait("Pasted document", () => editor.Current.HasKeyboardFocus && Title(window).StartsWith("*") &&
            value.Current.Value.Replace("\r\n", "\n").Replace("\r", "\n") == block.Replace("\r\n", "\n"));
        // Keep Ctrl clear of the previous paste. Start both keys after settling,
        // and release the modifier after timing so no fixed key delay is measured.
        try {
            Act("save-64KiB", editor, () => {
                Stroke(Keys.ControlKey, false);
                Key(Keys.S);
            }, () => File.Exists(path) && new FileInfo(path).Length == 65536);
        } finally { Stroke(Keys.ControlKey, true); }
        if (!ReadOutput(path).SequenceEqual(Encoding.UTF8.GetBytes(block)))
            throw new InvalidDataException("Saved bytes differ");
        result = "65536";
    }

    void ZoomPicture()
    {
        OpenPicture();
        var bounds = root.Current.BoundingRectangle;
        // Outside a 512px image at 100%, inside the teal area at 110%.
        var edge = new System.Windows.Rect(bounds.X + bounds.Width / 2 + 268, bounds.Y + bounds.Height / 2, 1, 1);
        Func<bool> painted = () => {
            using (var b = Pixels(edge)) {
                var c = b.GetPixel(0, 0);
                return c.R < 60 && c.G > 100 && c.B > 100;
            }
        };
        Move(Target("ZoomInButton"));
        Wait("Initial 100% image", () => Zoom() == 100 && !painted());
        var button = Control("ZoomInButton");
        Act("zoom-110", button, () => { Mouse(true); Mouse(false); }, painted);
        Wait("Zoom control", () => Zoom() == 110);
        See("zoom", new[] { 100, Zoom() });
        result = "110";
        Press("ZoomOutButton");
        Wait("Restore zoom", () => Zoom() == 100);
    }

    bool Sample(int pair, int position)
    {
        string error = "";
        try {
            Execute();
            if (settings.Startup) {
                if (window == IntPtr.Zero || window != GetForegroundWindow())
                    throw new InvalidOperationException("Missing window at close");
                Measure(() => PostMessage(window, 0x10, 0, 0), () => !IsWindowVisible(window), out closeUs, out closePending);
            }
            Close();
        } catch (Exception ex) {
            error = string.IsNullOrEmpty(ex.Message) ? ex.GetType().Name : ex.Message;
            Difference("pair " + pair, ex.ToString());
            try { Screenshot(Step + "." + pair + ".png"); }
            catch (Exception e) { Log(e.Message); }
            try { Close(); }
            catch (Exception e) { Log(e.Message); }
        }
        var row = new { action, pair, position, program = side, us = microseconds, last_pending_us = pending, result, error,
            foreground_us = foreground, idle_us = idle, frame, process = processName, cpu_us = cpu, private_before = before, private_after = after,
            working_set = workingSet, peak_working_set = peakWorkingSet, read_bytes = read, written_bytes = written,
            close_us = closeUs, close_pending_us = closePending, open_us = openUs, count_us = countUs };
        File.AppendAllText(Output + app + ".jsonl", Json.Serialize(row) + "\n");
        return error == "";
    }

    static void Benchmark(string name)
    {
        if (name == "explorer") { Directory.CreateDirectory(Folder); Clipboard.Clear(); }
        // One unscored pair. Shuffle an equal number of AB and BA pairs.
        var random = new Random(settings.Seed);
        bool original = random.Next(2) == 0;
        var order = Enumerable.Range(0, settings.Pairs + 1).Select(i => i % 2 == 0 ? original : !original).ToArray();
        for (int i = settings.Pairs; i > 1; i--) {
            int j = random.Next(1, i + 1);
            bool swap = order[i]; order[i] = order[j]; order[j] = swap;
        }
        for (int pair = 0; pair <= settings.Pairs; pair++) {
            // A failed attempt can leave a document or an import behind.
            if (!new Scenario(name, order[pair]).Sample(pair, 1) ||
                !new Scenario(name, !order[pair]).Sample(pair, 2)) {
                Log(name + ": stopped at failed pair " + pair);
                return;
            }
        }
        Log(name + ": one warm-up pair and " + settings.Pairs + " measured pairs");
    }
}
