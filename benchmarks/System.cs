using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;

partial class Scenario
{
    static string Installed(string name)
    {
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "WinBlood", name + ".exe");
    }

    // The driver has no foreground window after the idle interval. Give both
    // programs an interactive launch through the same signed-in shell.
    void InteractiveLaunch(string exe, string args, string title)
    {
        // Run strips the outside quotes of a command with two quoted paths.
        // Our test documents and folders are in paths without spaces.
        var argument = args.Trim('"');
        if (argument.Contains(" ")) throw new InvalidDataException("Unexpected lab path");
        var dialog = RunDialog("\"" + exe + "\"" + (argument.Length == 0 ? "" : " " + argument));
        Chord(dialog, Keys.Enter);
        Wait("Opening " + app, () => {
            var h = GetForegroundWindow();
            if (h == dialog || !IsWindowVisible(h) || !Title(h).Contains(title)) return false;
            window = h;
            root = AutomationElement.FromHandle(h);
            return true;
        }, 20000);
        if (!microsoft) {
            int id;
            GetWindowThreadProcessId(window, out id);
            using (var process = OpenProcess(0x1000, false, id)) RequireImage(process, exe);
        }
    }

    // Use the ordinary, signed-in user's query APIs on both sides. Count only
    // real hits in the test directory. Neither probe can fall back to a walk.
    static object InCatalog(string path, string word, int count, bool original)
    {
        string database = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "WinBlood", "Index", "documents.db");
        string args = "--indexed \"" + path + "\" " + word + " " + count;
        if (!original) args += " \"" + database + "\"";
        var probe = new ProcessStartInfo(Path.GetFullPath("fixtures.exe"), args) { UseShellExecute = false, CreateNoWindow = true };
        var timer = Stopwatch.StartNew();
        long pending = 0;
        do {
            long start = timer.Elapsed.Ticks / 10;
            using (var p = Process.Start(probe)) {
                if (!p.WaitForExit(15000)) throw new TimeoutException("Index probe");
                if (p.ExitCode == 0) return new { us = timer.Elapsed.Ticks / 10, last_pending_us = pending, count };
                if (p.ExitCode != 3) throw new InvalidDataException("Index probe failed: " + p.ExitCode);
            }
            pending = start;
            Thread.Sleep(200);
        } while (timer.Elapsed.TotalSeconds < 120);
        throw new TimeoutException("Index contents: " + word);
    }

    object FindFiles(string folder, string word, string[] paths)
    {
        Launch(folder);
        Rows(1);
        Key(Keys.ControlKey, Keys.F);
        Wait("Search box", () => AutomationElement.FocusedElement.Current.ControlType == ControlType.Edit);
        Clipboard.SetText(word);
        action = "Explorer search: " + word;
        long firstUs = 0;
        TimeAction(() => { Key(Keys.ControlKey, Keys.V); Key(Keys.Enter); }, () => {
            var first = FirstItem();
            if (first == null || first.Current.IsOffscreen || !first.Current.Name.StartsWith("OrchidThread")) return false;
            if (firstUs == 0) firstUs = watch.Elapsed.Ticks / 10;
            var count = Id("PropertyValue");
            return count != null &&
                new string(count.Current.Name.Where(char.IsDigit).ToArray()) == paths.Length.ToString();
        });
        SelectFirst();
        Clipboard.Clear();
        Key(Keys.ControlKey, Keys.A);
        Key(Keys.ControlKey, Keys.C);
        string[] selected = null;
        Wait("Copy matches", () => (selected = CopiedFiles()) != null);
        if (selected.Length != paths.Length || paths.Except(selected, StringComparer.OrdinalIgnoreCase).Any())
            throw new InvalidDataException("Incorrect search results: " + word);
        Clipboard.Clear();
        Close();
        return new { us = microseconds, last_pending_us = pending, count = selected.Length, first_us = firstUs };
    }

    object SortAndCopy(string folder, string[] paths)
    {
        Launch(folder);
        Named(string.Format(System.Globalization.CultureInfo.GetCultureInfo(guest.Language), ui["items"], paths.Length));
        Key(Keys.ControlKey, Keys.ShiftKey, Keys.D6); // Details
        AutomationElement name = null;
        Wait("Name column", () => {
            name = Find(root, AutomationElement.ClassNameProperty, "UIColumnHeader");
            var first = FirstItem();
            return name != null && !name.Current.IsOffscreen && first != null && first.Current.Name.StartsWith("OrchidThread0");
        });
        Move(name.Current.BoundingRectangle, 0.25);
        Thread.Sleep(250); // Same settling interval as the standalone click tests.
        action = "Sort by name";
        TimeAction(() => { Mouse(true); Mouse(false); }, () => {
            var first = FirstItem();
            return first != null && first.Current.Name.StartsWith("OrchidThread299");
        });
        var sort = new { us = microseconds, last_pending_us = pending };
        SelectFirst();
        Clipboard.Clear();
        Key(Keys.ControlKey, Keys.A);
        Key(Keys.ControlKey, Keys.C);
        string[] selection = null;
        Wait("Copy source paths", () => (selection = CopiedFiles()) != null);
        if (!selection.SequenceEqual(paths.Reverse(), StringComparer.OrdinalIgnoreCase))
            throw new InvalidDataException("Incorrect descending order");
        Key(Keys.Menu, Keys.Up);
        Rows(1);
        string parent = Directory.GetParent(folder).FullName;
        action = "Paste files";
        TimeAction(() => Key(Keys.ControlKey, Keys.V), () => {
            var count = Id("PropertyValue");
            return window == GetForegroundWindow() && count != null &&
                new string(count.Current.Name.Where(char.IsDigit).ToArray()) == (paths.Length + 1).ToString();
        });
        foreach (var path in paths) {
            var to = Path.Combine(parent, Path.GetFileName(path));
            if (!ReadOutput(to).SequenceEqual(File.ReadAllBytes(path))) throw new InvalidDataException("Incorrect copy");
        }
        Clipboard.Clear();
        Close();
        return new { sort, copy = new { us = microseconds, last_pending_us = pending, count = paths.Length } };
    }

    void EditDocument(string path, string text)
    {
        Launch(path);
        var editor = Named(ui["editor"]);
        Wait("Editor ready", () => editor.Current.HasKeyboardFocus);
        Clipboard.SetText("Done");
        // Notepad can process the save key after a long paste. Keep Ctrl down
        // until the file changes, as in the standalone save test.
        try {
            Stroke(Keys.ControlKey, false);
            Key(Keys.End);
            Key(Keys.V);
            Wait("Modified", () => Title(window).StartsWith("*") && editor.Current.HasKeyboardFocus);
            Key(Keys.S);
            Wait("Saved", () => !Title(window).StartsWith("*") && File.Exists(path) && new FileInfo(path).Length == text.Length + 4);
        } finally { Stroke(Keys.ControlKey, true); }
        if (Encoding.UTF8.GetString(ReadOutput(path)) != text + "Done") throw new InvalidDataException("Large document bytes");
    }

    object taskSample;

    void StartTaskManager()
    {
        string title, args;
        string target = Command("", out title, out args);
        var dialog = RunDialog("\"" + target + "\"");
        action = "Task Manager foreground";
        TimeAction(() => Chord(dialog, Keys.Enter), () => {
            window = GetForegroundWindow();
            return window != dialog && IsWindowVisible(window) && Title(window).Contains(title);
        });
        root = AutomationElement.FromHandle(window);
    }

    [DllImport("kernel32.dll")] static extern SafeProcessHandle OpenProcess(int access, bool inherit, int id);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    static extern bool QueryFullProcessImageName(SafeProcessHandle h, int flags, StringBuilder path, ref int length);
    [DllImport("kernel32.dll")] static extern bool GetProcessTimes(SafeProcessHandle h, out long started, out long end,
        out long kernel, out long user);

    static void RequireImage(SafeProcessHandle h, string expectedPath)
    {
        var path = new StringBuilder(512);
        int length = path.Capacity;
        if (h.IsInvalid || !QueryFullProcessImageName(h, 0, path, ref length) ||
            !path.ToString().Equals(expectedPath, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Unexpected launch target: " + path);
    }

    static long CpuTime(SafeProcessHandle h)
    {
        long start, end, kernel, user;
        if (!GetProcessTimes(h, out start, out end, out kernel, out user)) throw new InvalidOperationException("Task Manager CPU");
        return (kernel + user) / 10;
    }

    object TaskUsage(long lower, long upper)
    {
        int id;
        GetWindowThreadProcessId(window, out id);
        using (var p = Process.GetProcessById(id))
        using (var h = OpenProcess(0x1000, false, id)) {
            RequireImage(h, microsoft ? Environment.SystemDirectory + @"\Taskmgr.exe" : Installed("taskmgr"));
            Thread.Sleep(1500);
            long start = CpuTime(h);
            var timer = Stopwatch.StartNew();
            Thread.Sleep(5000);
            long used = CpuTime(h) - start;
            timer.Stop();
            p.Refresh();
            return new { us = microseconds, last_pending_us = pending, refresh_us = upper,
                refresh_pending_us = lower, private_bytes = p.PrivateMemorySize64,
                working_set = p.WorkingSet64, cpu_us = used, idle_us = timer.Elapsed.Ticks / 10 };
        }
    }

    // Process commit explains what stayed resident. It must not be added
    // to the guest's physical memory or treated as a sum of working sets.
    static object Residents()
    {
        var names = new[] { "explorer", "SearchHost", "SearchIndexer", "search", "indexer" };
        return names.ToDictionary(name => name, name =>
            Process.GetProcessesByName(name).Select(p => { using (p) return p.PrivateMemorySize64; }).ToArray());
    }

    static void SystemBenchmark()
    {
        bool original = settings.Program == "Microsoft";
        if (guest.Computer.ToUpperInvariant() != "WB-INSTALLATION" || settings.Mode != "bench" || settings.Reuse ||
            (!original && settings.Program != "WinBlood") || original == File.Exists(Installed("search")))
            throw new InvalidOperationException("Expected a fresh Installation guest with the selected programs");

        var reading = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Reading");
        if (Directory.Exists(reading)) throw new InvalidDataException("Existing test data");
        string archive = Directory.CreateDirectory(Path.Combine(reading, "Archive")).FullName;
        var paths = Enumerable.Range(0, 300).Select(i => Path.Combine(archive, "OrchidThread" + i + ".txt")).ToArray();
        string document = Path.GetFullPath("Book.txt");
        string text = string.Concat(Enumerable.Repeat("0123456789abcd\r\n", 65536));
        File.WriteAllText(document, text);

        using (var counters = new Counters()) {
            if (!original) {
                using (var resident = Process.Start(Installed("search"), "--startup")) {
                    if (resident.WaitForExit(1000)) throw new InvalidOperationException("Search exited");
                }
            }
            // Let the restored guest settle, including first-time indexing.
            Thread.Sleep(45000);
            if (Process.GetProcessesByName("SearchIndexer").Length == 0 || (!original &&
                (Process.GetProcessesByName("search").Length != 1 || Process.GetProcessesByName("indexer").Length < 2)))
                throw new InvalidOperationException("Search or indexer missing");
            Log("Ready");
            for (int i = 0; i < paths.Length; i++) File.WriteAllText(paths[i], i < 100 ? "Copperglade" : "Notebook");
            var batch = InCatalog(paths[0], "Copperglade", 100, original);
            File.WriteAllText(paths[0], "Northwindtrail");
            var update = InCatalog(paths[0], "Northwindtrail", 1, original);
            Log("Both index probes passed");

            var calc = new Scenario("calculator", original);
            var editor = new Scenario("notepad", original);
            var explorer = new Scenario("explorer", original);
            var photos = new Scenario("photos", original);
            Thread.Sleep(15000);
            var idle = counters.Sample(30);
            var residents = Residents();
            Log("Idle sampled");
            long calculation = 0, editing = 0, folder = 0, picture = 0;
            var active = counters.Sample(0, () => {
                var step = Stopwatch.StartNew();
                calc.Launch();
                calc.Control("equalButton");
                calc.Formula("7+5=");
                Wait("Calculation", () => calc.Display() == "12");
                calculation = step.Elapsed.Ticks / 10;
                step.Restart();
                editor.EditDocument(document, text);
                editing = step.Elapsed.Ticks / 10;
                step.Restart();
                explorer.Launch(archive);
                explorer.Named(string.Format(System.Globalization.CultureInfo.GetCultureInfo(guest.Language), ui["items"], paths.Length));
                explorer.SelectFirst();
                folder = step.Elapsed.Ticks / 10;
                step.Restart();
                photos.Photos();
                picture = step.Elapsed.Ticks / 10;
            });
            if (new[] { calc, editor, explorer, photos }.Any(a => !IsWindowVisible(a.window)))
                throw new InvalidDataException("Four open windows expected");
            Log("Four windows ready");
            Thread.Sleep(5000);
            var loaded = counters.Sample(30);
            foreach (var a in new[] { photos, explorer, editor, calc }) a.Close();
            Thread.Sleep(5000);
            var closed = counters.Sample(15);
            Log("Closed");
            var names = explorer.FindFiles(reading, "OrchidThread", paths);
            var contents = explorer.FindFiles(reading, "Northwindtrail", new[] { paths[0] });
            Log("Both search results verified");
            var files = explorer.SortAndCopy(archive, paths);
            Log("Sort and copy verified");
            var task = new Scenario("taskmgr", original);
            task.TaskManager();
            var row = new { pair = settings.Pair, position = settings.Position, program = settings.Program,
                residents, idle, active, loaded, closed, batch, update, names, contents, files,
                steps_us = new { calculation, editing, folder, picture }, taskmgr = task.taskSample };
            File.WriteAllText(Output + "system.jsonl", Json.Serialize(row) + "\n");
        }
    }
}
