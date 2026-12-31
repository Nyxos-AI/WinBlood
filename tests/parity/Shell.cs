using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Text;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;
using Microsoft.Win32;

partial class Scenario
{
    static string Picture()
    {
        var path = Path.GetFullPath("Scene.png");
        using (var picture = new Bitmap(512, 320)) {
            using (var g = Graphics.FromImage(picture)) {
                g.Clear(Color.DarkCyan);
                g.FillRectangle(Brushes.Coral, 80, 40, 220, 170);
            }
            picture.Save(path, ImageFormat.Png);
        }
        return path;
    }

    void OpenPicture()
    {
        var path = Picture();
        var opening = Stopwatch.StartNew();
        Launch(path);
        SizeMediaWindow();
        Control("ZoomSlider");
        var bounds = root.Current.BoundingRectangle;
        Wait("Photo painted", () => {
            using (var image = Pixels(bounds)) {
                Color middle = image.GetPixel(image.Width / 2, image.Height / 2);
                return middle.R > 210 && middle.G < 170 && middle.B < 120;
            }
        });
        openUs = opening.Elapsed.Ticks / 10;
    }

    double Zoom()
    {
        return ((RangeValuePattern)Control("ZoomSlider").GetCurrentPattern(RangeValuePattern.Pattern)).Current.Value;
    }

    void Photos()
    {
        OpenPicture();
        var type = Id("FileTypeText");
        var dimensions = Id("DimensionText");
        See("picture", new { format = type == null ? "" : type.Current.Name,
            dimensions = dimensions == null ? "" : dimensions.Current.Name });
        double initial = Zoom();
        Press("ZoomInButton");
        Wait("Zoom in", () => Zoom() > initial);
        See("zoom", new[] { initial, Zoom() });
        Press("ZoomOutButton");
        Wait("Zoom out", () => Zoom() == initial);
        See("restore", Zoom());
    }

    static bool searchResident;

    AutomationElement SearchBox()
    {
        if (!microsoft && !searchResident) {
            Launch();
            searchResident = true;
        } else {
            if (microsoft) Chord(GetForegroundWindow(), Keys.LWin, Keys.S);
            else Chord(GetForegroundWindow(), Keys.ControlKey, Keys.Menu, Keys.S);
            Wait("Search", () => Title(GetForegroundWindow()) == ui[microsoft ? "windowsSearch" : "search"]);
            window = GetForegroundWindow();
            root = AutomationElement.FromHandle(window);
        }
        AutomationElement input = null;
        Wait("Search box", () => (input = Find(root, AutomationElement.ControlTypeProperty, ControlType.Edit)) != null &&
            input.Current.HasKeyboardFocus && ((ValuePattern)input.GetCurrentPattern(ValuePattern.Pattern)).Current.Value == "");
        // Settle both empty panels before timing any keystrokes.
        Thread.Sleep(2000);
        return input;
    }

    void TypeQuery()
    {
        foreach (char c in ui["calculator"].ToUpperInvariant()) Key((Keys)c);
    }

    bool FirstResult(bool match)
    {
        var list = Id("ResultsList");
        if (list == null) return false;
        var row = Find(list, AutomationElement.ControlTypeProperty, ControlType.ListItem);
        return row != null && row.Current.IsEnabled && !row.Current.IsOffscreen &&
            (!match || row.Current.Name.Split(',')[0].Trim() == ui["calculator"]);
    }

    string Submit(AutomationElement input)
    {
        var value = (ValuePattern)input.GetCurrentPattern(ValuePattern.Pattern);
        TypeQuery();
        Wait("Query entered", () => value.Current.Value == ui["calculator"].ToLowerInvariant());
        var query = value.Current.Value;
        // The new composer accepts text before its results can handle Enter.
        // The legacy search box submits the query itself.
        if (input.Current.AutomationId == "Entry") Wait("Search results", () => FirstResult(false));
        Key(Keys.Enter);
        return query;
    }

    bool CalculatorReady()
    {
        var h = GetForegroundWindow();
        if (Title(h) != ui["calculator"]) return false;
        window = h;
        root = AutomationElement.FromHandle(window);
        var equals = Id("equalButton");
        return equals != null && !equals.Current.IsOffscreen && equals.Current.IsEnabled;
    }

    void Search()
    {
        if (settings.Mode != "test") { SearchQuery(); return; }

        // Enable the installed shortcuts only in the disposable test profile.
        const string key = @"Software\WinBlood\Setup\search";
        using (var current = Registry.CurrentUser.OpenSubKey(key))
            if (current != null) throw new InvalidOperationException("Search already installed");
        Registry.CurrentUser.CreateSubKey(key).Dispose();
        try {
            var panel = SearchQuery();
            Wait("Calculator in front", () => GetForegroundWindow() == window && !IsWindowVisible(panel));
            CheckShortcut(panel, Keys.S);
            CheckShortcut(panel, Keys.Q);
            CheckShortcut(panel, Keys.S, extended: true);
        } finally { Registry.CurrentUser.DeleteSubKey(key, false); }
    }

    void CheckShortcut(IntPtr panel, Keys key, bool extended = false)
    {
        Stroke(Keys.LWin, false);
        try {
            Stroke(key, false, extended);
            Stroke(key, true, extended);
        } finally { Stroke(Keys.LWin, true); }
        Wait("Win+" + key, () => {
            var active = GetForegroundWindow();
            if (active == panel) return IsWindowVisible(panel);
            if (active != IntPtr.Zero && active != window && Title(active) == ui["windowsSearch"])
                throw new InvalidOperationException("Windows Search opened before WinBlood");
            return false;
        }, 3000, 5);
        Chord(panel, Keys.Escape);
        // A pending focus retry can reopen Search just after the closing animation.
        bool hidden = false;
        Wait("Return to Calculator", () => {
            bool previous = hidden;
            hidden = GetForegroundWindow() == window && !IsWindowVisible(panel);
            return hidden && previous;
        }, 3000, 100);
    }

    IntPtr SearchQuery()
    {
        var input = SearchBox();
        var search = window;
        string query = null;
        if (settings.Preview) {
            // The preview can paint the top match before it accepts Enter.
            // Verify activation after timing, with the same pause on both sides.
            // Recent items can already show Calculator in the empty panel.
            var value = (ValuePattern)input.GetCurrentPattern(ValuePattern.Pattern);
            Act("first-calculator-match", input, TypeQuery, () =>
                value.Current.Value == ui["calculator"].ToLowerInvariant() && FirstResult(true));
            query = value.Current.Value;
            Thread.Sleep(500);
            Key(Keys.Enter);
            Wait("Opening Calculator", CalculatorReady);
        } else {
            Act("search-to-calculator", input, () => query = Submit(input), CalculatorReady);
        }
        result = Title(window);
        See("query", query);
        See("result", new { title = result, equals = Control("equalButton").Current.Name });
        return search;
    }

    string ProcessList(Action captured = null)
    {
        Screenshot("Processes.png");
        if (captured != null) captured();
        var info = new ProcessStartInfo(Path.GetFullPath("fixtures.exe"), "--ocr Processes.png") {
            UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, StandardOutputEncoding = Encoding.UTF8
        };
        using (var ocr = Process.Start(info)) {
            string text = ocr.StandardOutput.ReadToEnd();
            ocr.WaitForExit();
            if (ocr.ExitCode != 0) throw new InvalidOperationException("Windows OCR unavailable");
            return text;
        }
    }

    void TaskManager()
    {
        if (settings.Program == null) {
            using (Process.Start(Environment.SystemDirectory + @"\calc.exe"))
                Wait("Probe window", () => Title(GetForegroundWindow()) == ui["calculator"]);
        } else {
            var marker = new Scenario("calculator", microsoft);
            marker.Launch();
            marker.Control("equalButton");
        }
        var calculator = GetForegroundWindow();
        // An installed desktop app can appear under its English file description.
        Func<string, bool> listed = text => text.Contains(ui["calculator"]) ||
            (settings.Program == "WinBlood" && text.Contains("Calculator"));
        if (settings.Program == null) Launch();
        else StartTaskManager();
        string table = "";
        Wait("Calculator in process list", () => listed(table = ProcessList()) &&
            table.Contains(ui["processes"]) && table.Contains("Apps (2)"), 12000, 300);
        See("processes", new { calculator = listed(table), cpu = table.Contains("CPU"),
            twoApps = table.Contains("Apps (2)") });
        var refresh = Stopwatch.StartNew();
        PostMessage(calculator, 0x10, 0, 0);
        Wait("Calculator closed", () => !IsWindowVisible(calculator));
        long lower = 0, upper = 0;
        Wait("Process list refreshed", () => {
            long start = refresh.Elapsed.Ticks / 10;
            table = ProcessList(() => upper = refresh.Elapsed.Ticks / 10);
            if (table.Contains(ui["processes"]) && table.Contains("Apps (1)") && !listed(table)) return true;
            lower = start;
            return false;
        }, 12000, 300);
        See("closed", new { calculator = listed(table), oneApp = table.Contains("Apps (1)") });
        if (settings.Program != null) taskSample = TaskUsage(lower, upper);
        // Windows runs its Task Manager at higher integrity. It is the final window
        // in the guest and is discarded with the checkpoint.
        if (microsoft) window = IntPtr.Zero;
    }
}
