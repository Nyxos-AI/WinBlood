using System;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;

partial class Scenario
{
    // Use the same signed-in shell for both activations. Confirm the full Run
    // command before sending Enter to avoid launching a previous history entry.
    static IntPtr RunDialog(string command)
    {
        // Explorer can keep an invisible search window in the foreground.
        // Win+R is a shell shortcut. Only the subsequent keys need a target.
        Wait("Foreground before Run", () => {
            var foreground = GetForegroundWindow();
            Thread.Sleep(100);
            return foreground == GetForegroundWindow();
        });
        SendChord(Keys.LWin, Keys.R);
        IntPtr dialog = IntPtr.Zero;
        Wait("Run", () => Class(dialog = GetForegroundWindow()) == "#32770" && Title(dialog) == ui["run"]);
        var box = AutomationElement.FromHandle(dialog);
        AutomationElement edit = null;
        Wait("Run edit", () => (edit = Find(box, AutomationElement.ControlTypeProperty, ControlType.Edit)) != null &&
            edit.Current.HasKeyboardFocus);
        Clipboard.SetText(command);
        Chord(dialog, Keys.ControlKey, Keys.A);
        Chord(dialog, Keys.ControlKey, Keys.V);
        var value = (ValuePattern)edit.GetCurrentPattern(ValuePattern.Pattern);
        Wait("Launch command", () => value.Current.Value == command);
        return dialog;
    }

    void Startup()
    {
        action = "start-" + app;
        string title, args, path = "";
        Func<AutomationElement> find;
        switch (app) {
            case "calculator": find = () => Id("equalButton"); break;
            case "explorer":
                path = Path.GetFullPath("Bench");
                find = () => Find(root, AutomationElement.NameProperty, "Batch");
                break;
            case "mediaplayer": find = () => Find(root, AutomationElement.NameProperty, ui["open"]); break;
            case "notepad":
                path = Path.GetFullPath("Start.txt");
                File.WriteAllText(path, "Hello");
                find = () => Find(root, AutomationElement.NameProperty, ui["editor"]);
                break;
            case "camera": find = () => Id("settingsButton"); break;
            case "clock": find = () => Id("StopwatchButton"); break;
            case "photos":
                path = Picture();
                find = () => Id("ZoomInButton");
                break;
            case "snippingtool": find = () => Id("NewCaptureButton"); break;
            case "soundrecorder": find = () => Id("ImportFileButton"); break;
            default: throw new ArgumentException("No launch workload: " + app);
        }
        var target = Command(path, out title, out args);
        var dialog = RunDialog(target + (args == "" ? "" : " " + args));
        AutomationElement control = null;
        TimeAction(() => Chord(dialog, Keys.Enter), () => {
            var h = GetForegroundWindow();
            if (h == dialog || !IsWindowVisible(h) || !Title(h).Contains(title)) return false;
            if (foreground == 0) foreground = watch.Elapsed.Ticks / 10;
            window = h;
            root = AutomationElement.FromHandle(h);
            control = find();
            return control != null && !control.Current.IsOffscreen && control.Current.IsEnabled &&
                !control.Current.BoundingRectangle.IsEmpty;
        });

        // Allow launch work to settle. Counters describe the UI process over
        // this interval only, including the shell if it owns the folder view.
        Thread.Sleep(1500);
        CountProcess(control, () => {
            var quiet = Stopwatch.StartNew();
            Thread.Sleep(1000);
            idle = quiet.Elapsed.Ticks / 10;
        });
        if (window != GetForegroundWindow()) throw new InvalidOperationException("Lost foreground");
        var readyLabel = control.Current.Name;
        switch (app) {
            case "calculator":
                Key(Keys.D7);
                Wait("Digit", () => Display() == "7");
                break;
            case "explorer":
                Rows(1);
                SelectFirst();
                break;
            case "camera":
                CameraSettings();
                break;
            case "clock":
                Press("StopwatchButton");
                WatchState("stopped");
                break;
            case "snippingtool":
                SwitchCapture();
                break;
            case "photos":
                Press("ZoomInButton");
                Wait("Zoom", () => Zoom() == 110);
                Press("ZoomOutButton");
                Wait("Restore picture", () => Zoom() == 100);
                break;
            case "soundrecorder":
            case "mediaplayer":
                if (app == "mediaplayer") Key(Keys.ControlKey, Keys.O);
                else Press("ImportFileButton");
                // Escape can cancel the folder refresh instead of closing the dialog.
                var picker = AutomationElement.FromHandle(FilePicker());
                AutomationElement cancel = null;
                Wait("Cancel button", () => (cancel = Find(picker, AutomationElement.NameProperty, ui["cancel"])) != null &&
                    cancel.Current.IsEnabled && !cancel.Current.IsOffscreen);
                ((InvokePattern)cancel.GetCurrentPattern(InvokePattern.Pattern)).Invoke();
                Wait("Return from picker", () => GetForegroundWindow() == window);
                break;
            case "notepad":
                var text = (ValuePattern)control.GetCurrentPattern(ValuePattern.Pattern);
                if (text.Current.Value != "Hello" || !control.Current.HasKeyboardFocus)
                    throw new InvalidDataException("Document not ready");
                break;
        }
        result = readyLabel;
    }
}
