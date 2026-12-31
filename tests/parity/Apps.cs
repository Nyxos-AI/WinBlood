using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;

partial class Scenario
{
    void Notepad()
    {
        var path = Path.GetFullPath("Document.txt");
        const string text = "First\r\nSecond\r\n";
        File.WriteAllText(path, text);
        Launch(path);
        var editor = Named(ui["editor"]);
        var value = (ValuePattern)editor.GetCurrentPattern(ValuePattern.Pattern);
        Wait("Loaded document", () => value.Current.Value.Contains("Second"));
        See("editor", new { focused = editor.Current.HasKeyboardFocus, addTab = Control("AddButton").Current.Name });
        Key(Keys.ControlKey, Keys.End);
        const string paste = "Café ☕";
        Clipboard.SetText(paste);
        Key(Keys.ControlKey, Keys.V);
        Wait("Paste", () => value.Current.Value.EndsWith(paste));
        See("paste", value.Current.Value);
        Key(Keys.ControlKey, Keys.Z);
        Wait("Undo", () => !value.Current.Value.Contains(paste));
        See("undo", value.Current.Value);
        Key(Keys.ControlKey, Keys.Y);
        Wait("Redo", () => value.Current.Value.EndsWith(paste));
        Key(Keys.ControlKey, Keys.S);
        string saved = null;
        Wait("Save", () => (saved = Encoding.UTF8.GetString(ReadOutput(path))) == text + paste);
        See("saved", saved);
    }

    void WatchState(string state)
    {
        See(state, new { button = Control("StopwatchPlayPauseButton").Current.Name,
            canLap = Control("StopWatchLapButton").Current.IsEnabled,
            canReset = Control("StopWatchResetButton").Current.IsEnabled });
    }

    void Clock()
    {
        Launch();
        const string toggle = "StopwatchPlayPauseButton", reset = "StopWatchResetButton";
        const string lap = "StopWatchLapButton", time = "StopwatchTimerText";
        Press("StopwatchButton");
        var reading = Control(time);
        string zero = reading.Current.Name;
        string start = Control(toggle).Current.Name;
        WatchState("stopped");
        ClickUntil("first-tick", toggle, () => reading.Current.Name != zero);
        result = Control(toggle).Current.Name;
        var flag = Target(lap);
        WatchState("running");
        Click(flag);
        Press(toggle);
        Wait("Pause", () => Control(toggle).Current.Name == start && Control(reset).Current.IsEnabled);
        string paused = Control(time).Current.Name;
        Thread.Sleep(400);
        See("paused", new { button = Control(toggle).Current.Name, frozen = paused != zero && Control(time).Current.Name == paused });
        Press(reset);
        Wait("Reset", () => Control(time).Current.Name == zero);
        WatchState("reset");
    }

    void Camera()
    {
        Launch();
        var missing = Named(ui["noCamera"]);
        See("noDevice", new { message = missing.Current.Name, helpEnabled = Named(ui["help"]).Current.IsEnabled,
            settings = Control("settingsButton").Current.Name });
        CameraSettings();
    }

    void CameraSettings()
    {
        ClickUntil("camera-settings", "settingsButton", () => {
            var back = Id("MenuCloseButton");
            return back != null && !back.Current.IsOffscreen && back.Current.IsEnabled;
        });
        result = Control("MenuCloseButton").Current.Name;
        See("settings", result);
        Press("MenuCloseButton");
        See("back", Named(ui["noCamera"]).Current.Name);
    }

    void SnippingTool()
    {
        Launch();
        SwitchCapture();
    }

    void SwitchCapture()
    {
        const string mode = "CaptureModeToggleSwitch";
        var command = Control("NewCaptureButton");
        var picture = command.Current.Name;
        See("picture", new { capture = picture, mode = Control(mode).Current.Name,
            canDelay = Control("SnipDelayComboBox").Current.IsEnabled });
        ClickUntil("video-mode", mode, () => command.Current.Name != picture, 0.75);
        result = Control("NewCaptureButton").Current.Name;
        See("video", new { capture = result, mode = Control(mode).Current.Name });
        Click(Control(mode).Current.BoundingRectangle, 0.25);
        Wait("Picture", () => Control("NewCaptureButton").Current.Name == picture);
        See("restore", new { canChooseShape = Control("SnippingModeComboBox").Current.IsEnabled,
            textExtractor = Control("LaunchTextExtractorButton").Current.Name });
    }

    void SoundRecorder()
    {
        Launch();
        var missing = Named(ui["noInput"]);
        See("noDevice", new { message = missing.Current.Name, canRecord = Control("RecordButton").Current.IsEnabled,
            canPlay = Control("PlayPauseButton").Current.IsEnabled, canImport = Control("ImportFileButton").Current.IsEnabled });
        var copy = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), ui["recordings"], "Silence.wav");
        if (File.Exists(copy)) throw new InvalidDataException("Recording already present");
        Silence();
        var button = Control("ImportFileButton");
        Press("ImportFileButton");
        var dialog = FillDialog("Silence.wav");
        Act("import-2s-wav", button, () => Chord(dialog, Keys.Enter), () =>
            window == GetForegroundWindow() && File.Exists(copy) && new FileInfo(copy).Length == 32044, dialog);
        CheckRecording();
        if (!ReadOutput(copy).SequenceEqual(File.ReadAllBytes("Silence.wav")))
            throw new InvalidDataException("Imported bytes differ");
        result = "32044";
        Close();
        File.Delete(copy);
    }

    static void Silence()
    {
        // Two seconds of silent mono PCM, independent of microphones and audio drivers.
        using (var wav = new BinaryWriter(File.Create("Silence.wav"))) {
            wav.Write(Encoding.ASCII.GetBytes("RIFF"));
            wav.Write(32036);
            wav.Write(Encoding.ASCII.GetBytes("WAVEfmt "));
            wav.Write(16); wav.Write((short)1); wav.Write((short)1);
            wav.Write(8000); wav.Write(16000); wav.Write((short)2); wav.Write((short)16);
            wav.Write(Encoding.ASCII.GetBytes("data"));
            wav.Write(32000); wav.Write(new byte[32000]);
        }
    }

    void CheckRecording()
    {
        // The list can expose the file name before it exposes the duration.
        Match duration = null;
        Wait("Imported recording with duration", () => {
            var entry = root.FindAll(TreeScope.Descendants, new PropertyCondition(
                AutomationElement.ControlTypeProperty, ControlType.ListItem)).Cast<AutomationElement>()
                .FirstOrDefault(e => !e.Current.IsOffscreen && e.Current.Name.Contains("Silence"));
            if (entry == null) return false;
            duration = Regex.Match(entry.Current.Name, @"\b([1-9]\d*) " + ui["seconds"] + @"\b");
            return duration.Success;
        });
        See("import", new { twoSeconds = duration.Groups[1].Value == "2", canPlay = Control("PlayPauseButton").Current.IsEnabled });
    }
}
