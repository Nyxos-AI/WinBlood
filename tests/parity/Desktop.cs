using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;
using Rect = System.Windows.Rect;

// Only the signed-in desktop of the disposable guest receives input.
partial class Scenario
{
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out int pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int state);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int width, int height, int flags);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, int message, int w, int l);
    [DllImport("user32.dll")] static extern void mouse_event(int flags, int x, int y, int data, int extra);
    [DllImport("user32.dll")] static extern uint SendInput(int count, Input[] events, int size);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern int GetWindowText(IntPtr h, StringBuilder text, int length);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern int GetClassName(IntPtr h, StringBuilder text, int length);

    [StructLayout(LayoutKind.Explicit, Size = 40)] // INPUT on x64
    struct Input
    {
        [FieldOffset(0)] public int Type;
        [FieldOffset(8)] public ushort Key;
        [FieldOffset(12)] public int Flags;
    }

    IntPtr window;
    AutomationElement root;
    static float scale;

    static void LogDesktop()
    {
        SetProcessDPIAware();
        using (var graphics = Graphics.FromHwnd(IntPtr.Zero)) {
            scale = graphics.DpiX / 96f;
            Log("Desktop " + SystemInformation.VirtualScreen + " at " + graphics.DpiX + " DPI");
        }
    }

    static string Title(IntPtr h)
    {
        var b = new StringBuilder(512);
        GetWindowText(h, b, b.Capacity);
        return b.ToString();
    }

    static string Class(IntPtr h)
    {
        var b = new StringBuilder(128);
        GetClassName(h, b, b.Capacity);
        return b.ToString();
    }

    static void Wait(string what, Func<bool> ready, int timeout = 10000, int interval = 20, Action pause = null)
    {
        var timer = Stopwatch.StartNew();
        do {
            try { if (ready()) return; }
            catch (ElementNotAvailableException) { }
            catch (COMException) { }
            catch (ExternalException ex) { if (ex.ErrorCode != unchecked((int)0x800401D0)) throw; } // clipboard busy
            catch (IOException ex) { if (ex.HResult != unchecked((int)0x80070020)) throw; } // sharing violation
            if (pause == null) Thread.Sleep(interval);
            else pause();
        } while (timer.ElapsedMilliseconds < timeout);
        throw new TimeoutException(what + " (foreground: " + Title(GetForegroundWindow()) + ")");
    }

    // A copy can already report its final size while its writer still holds it.
    static byte[] ReadOutput(string path)
    {
        byte[] bytes = null;
        Wait("Read " + path, () => File.Exists(path) && (bytes = File.ReadAllBytes(path)).Length > 0);
        return bytes;
    }

    string Command(string path, out string title, out string args)
    {
        title = path == "" ? ui[app] : Path.GetFileName(path);
        args = path == "" ? "" : "\"" + path + "\"";
        if (!microsoft) {
            if (settings.Program != null) return Installed(app);
            if (app == "search" && settings.Mode != "test") args = "--ctrl-alt-s";
            return Path.GetFullPath("wb-" + app + ".exe");
        }
        switch (app) {
            case "calculator": return Environment.SystemDirectory + @"\calc.exe";
            case "notepad": return Environment.SystemDirectory + @"\notepad.exe";
            case "taskmgr": return Environment.SystemDirectory + @"\Taskmgr.exe";
            case "explorer": return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe");
            case "mediaplayer": return Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)
                + @"\Microsoft\WindowsApps\MediaPlayer.exe";
            case "photos": args = ""; return path;
            default: return @"shell:AppsFolder\" + package + "_8wekyb3d8bbwe!App";
        }
    }

    void Launch(string path = "")
    {
        var before = GetForegroundWindow();
        string title, args;
        var exe = Command(path, out title, out args);
        if (settings.Program != null) {
            InteractiveLaunch(exe, args, title);
            return;
        }
        if (exe.StartsWith("shell:")) {
            args = exe;
            exe = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe");
        }
        var info = new ProcessStartInfo(exe, args) { UseShellExecute = exe.EndsWith(".png") };
        if (settings.Reuse) info.EnvironmentVariables["LOCALAPPDATA"] = Directory.CreateDirectory("Profile").FullName;
        using (var process = Process.Start(info)) {
            Wait("Opening " + app, () => {
                var h = GetForegroundWindow();
                if (h == before || !IsWindowVisible(h) || !Title(h).Contains(title)) return false;
                int pid;
                GetWindowThreadProcessId(h, out pid);
                if (!microsoft && process.Id != pid) return false;
                window = h;
                root = AutomationElement.FromHandle(h);
                return true;
            }, 20000);
        }
    }

    // Keep the seek and zoom controls visible on both sides, even with a small first-run window.
    void SizeMediaWindow()
    {
        var area = Screen.FromHandle(window).WorkingArea;
        int width = Math.Min((int)(1100 * scale), area.Width);
        int height = Math.Min((int)(700 * scale), area.Height);
        ShowWindow(window, 9); // restore
        if (!SetWindowPos(window, IntPtr.Zero, area.Left + (area.Width - width) / 2,
                area.Top + (area.Height - height) / 2, width, height, 0x14))
            throw new InvalidOperationException("Resize " + app);
    }

    void Close()
    {
        if (window == IntPtr.Zero) return;
        if (IsWindowVisible(window)) {
            PostMessage(window, 0x10, 0, 0); // WM_CLOSE, scoped to the window opened above
            Wait("Closing " + app, () => !IsWindowVisible(window));
        }
        window = IntPtr.Zero;
        root = null;
    }

    static AutomationElement Find(AutomationElement parent, AutomationProperty property, object value)
    {
        return parent.FindFirst(TreeScope.Descendants, new PropertyCondition(property, value));
    }

    AutomationElement Named(string name)
    {
        AutomationElement e = null;
        Wait(name, () => (e = Find(root, AutomationElement.NameProperty, name)) != null && !e.Current.IsOffscreen);
        return e;
    }

    // Navigation rails and toolbars can appear at their pre-animation positions.
    Rect Target(string id)
    {
        var last = Rect.Empty;
        Wait("Stable " + id, () => {
            var e = Id(id);
            if (e == null || !e.Current.IsEnabled || e.Current.IsOffscreen) return false;
            var bounds = e.Current.BoundingRectangle;
            if (!bounds.IsEmpty && last == bounds) return true;
            last = bounds;
            return false;
        }, 10000, 120);
        return last;
    }

    void Press(string id) { Click(Target(id)); }

    AutomationElement Id(string id)
    {
        return Find(root, AutomationElement.AutomationIdProperty, id);
    }

    AutomationElement Control(string id)
    {
        AutomationElement e = null;
        Wait(id, () => (e = Id(id)) != null && !e.Current.IsOffscreen);
        return e;
    }

    static void Stroke(Keys key, bool up, bool extended = false)
    {
        int flags = extended || (key >= Keys.Prior && key <= Keys.Down) || key == Keys.LWin ? 1 : 0;
        var e = new Input { Type = 1, Key = (ushort)key, Flags = flags | (up ? 2 : 0) };
        if (SendInput(1, new[] { e }, Marshal.SizeOf(typeof(Input))) != 1)
            throw new InvalidOperationException("SendInput");
    }

    static void Chord(IntPtr target, params Keys[] keys)
    {
        if (target == IntPtr.Zero || target != GetForegroundWindow())
            throw new InvalidOperationException("Lost focus to " + Title(GetForegroundWindow()));
        SendChord(keys);
    }

    static void SendChord(params Keys[] keys)
    {
        int held = 0;
        try {
            foreach (var k in keys) {
                Stroke(k, false);
                held++;
            }
            // WinUI handlers can consult the current modifier state after key down.
            if (held > 1) Thread.Sleep(30);
        } finally {
            while (held > 0) Stroke(keys[--held], true);
        }
    }

    void Key(params Keys[] keys) { Chord(window, keys); }

    IntPtr FilePicker()
    {
        IntPtr dialog = IntPtr.Zero;
        Wait("Open dialog", () => Class(dialog = GetForegroundWindow()) == "#32770" && dialog != window);
        var box = AutomationElement.FromHandle(dialog);
        Wait("File name", () => {
            var name = Find(box, AutomationElement.AutomationIdProperty, "1148");
            return name != null && !name.Current.IsOffscreen && name.Current.IsEnabled;
        });
        return dialog;
    }

    IntPtr FillDialog(string path)
    {
        var dialog = FilePicker();
        Clipboard.SetText(Path.GetFullPath(path));
        Chord(dialog, Keys.ControlKey, Keys.V);
        return dialog;
    }

    void Move(Rect bounds, double fraction = 0.5)
    {
        if (bounds.IsEmpty || window != GetForegroundWindow())
            throw new InvalidOperationException("Cannot reach control");
        var screen = SystemInformation.VirtualScreen;
        int x = (int)((bounds.X - screen.Left + fraction * bounds.Width) * 65536 / screen.Width);
        int y = (int)((bounds.Y - screen.Top + bounds.Height / 2) * 65536 / screen.Height);
        mouse_event(0xC001, x, y, 0, 0);
    }

    static void Mouse(bool down) { mouse_event(down ? 2 : 4, 0, 0, 0, 0); }

    void ClickUntil(string name, string id, Func<bool> ready, double fraction = 0.5)
    {
        Move(Target(id), fraction);
        Act(name, Control(id), () => { Mouse(true); Mouse(false); }, ready);
    }

    void Click(Rect bounds, double fraction = 0.5)
    {
        Move(bounds, fraction);
        Mouse(true);
        Mouse(false);
    }

    static Bitmap Pixels(Rect r)
    {
        var b = new Bitmap((int)r.Width, (int)r.Height);
        using (var g = Graphics.FromImage(b)) g.CopyFromScreen((int)r.Left, (int)r.Top, 0, 0, b.Size);
        return b;
    }

    void Screenshot(string path)
    {
        var screen = SystemInformation.VirtualScreen;
        var r = new Rect(screen.Left, screen.Top, screen.Width, screen.Height);
        if (root != null && window == GetForegroundWindow()) r.Intersect(root.Current.BoundingRectangle);
        if (!r.IsEmpty) using (var image = Pixels(r)) image.Save(path, ImageFormat.Png);
    }
}
