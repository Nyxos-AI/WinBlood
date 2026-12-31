using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Threading;
using System.Web.Script.Serialization;

partial class Scenario
{
    class Settings
    {
        public string Mode { get; set; }
        public string[] Apps { get; set; }
        public int Pairs { get; set; }
        public int Seed { get; set; }
        public int Files { get; set; }
        public bool Reuse { get; set; }
        public bool Startup { get; set; }
        public bool Preview { get; set; }
        public string Program { get; set; }
        public int Pair { get; set; }
        public int Position { get; set; }
        public string[] Pictures { get; set; }
    }

    class Guest
    {
        public string Computer { get; set; }
        public string User { get; set; }
        public string Windows { get; set; }
        public string Language { get; set; }
        public Dictionary<string, string> Apps { get; set; }
    }

    static Guest guest;
    static Dictionary<string, string> ui;
    string package;

    const string Output = @"out\";
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    static Settings settings;
    static bool failed;

    readonly string app, side;
    readonly bool microsoft;
    readonly Dictionary<string, object> observed = new Dictionary<string, object>();
    readonly Dictionary<string, object> expected;
    string Step { get { return Output + app + "." + side; } }

    Scenario(string name, bool original)
    {
        app = name;
        microsoft = original;
        side = original ? "Microsoft" : "WinBlood";
        if (settings.Mode != "reference")
            expected = Json.Deserialize<Dictionary<string, object>>(File.ReadAllText(@"references\" + app + ".json"));
    }

    static void Log(string message, bool error = false)
    {
        failed |= error;
        File.AppendAllText(Output + "report.txt", (error ? "! " : "") + message + "\n");
    }

    void Difference(string key, string reason)
    {
        Log(app + " " + side + " " + key + "  " + reason, true);
    }

    void See(string key, object value)
    {
        observed.Add(key, value);
        if (expected == null) return;
        object prior;
        bool same = expected.TryGetValue(key, out prior) && Json.Serialize(prior) == Json.Serialize(value);
        if (!same) {
            string reason = "expected " + Json.Serialize(prior) + ", got " + Json.Serialize(value);
            if (settings.Mode == "bench") throw new InvalidDataException(key + " " + reason);
            Difference(key, reason);
        }
        if (root == null) return;
        var path = "." + new string(key.Select(c => Path.GetInvalidFileNameChars().Contains(c) ? '_' : c).ToArray()) + ".png";
        if (!same || (settings.Pictures != null && settings.Pictures.Contains(app + ".WinBlood" + path)))
            Screenshot(Step + path);
    }

    void Execute()
    {
        See("windows", guest.Windows);
        See("language", guest.Language);
        Action check, workload;
        switch (app) {
            case "calculator": package = "Microsoft.WindowsCalculator"; check = Calculator; workload = CalculateResult; break;
            case "explorer": package = "explorer.exe"; check = Explorer; workload = Navigate; break;
            case "mediaplayer": package = "Microsoft.ZuneMusic"; check = MediaPlayer; workload = SeekVideo; break;
            case "notepad": package = "Microsoft.WindowsNotepad"; check = Notepad; workload = SaveText; break;
            case "clock": package = "Microsoft.WindowsAlarms"; check = workload = Clock; break;
            case "snippingtool": package = "Microsoft.ScreenSketch"; check = workload = SnippingTool; break;
            case "camera": package = "Microsoft.WindowsCamera"; check = workload = Camera; break;
            case "photos": package = "Microsoft.Windows.Photos"; check = Photos; workload = ZoomPicture; break;
            case "search": package = "SearchHost.exe"; check = workload = Search; break;
            case "taskmgr": package = "Taskmgr.exe"; check = TaskManager; workload = null; break;
            case "soundrecorder": package = "Microsoft.WindowsSoundRecorder"; check = workload = SoundRecorder; break;
            default: throw new ArgumentException(app);
        }
        See(package, guest.Apps[package]);
        if (settings.Mode != "bench") check();
        else if (settings.Startup) Startup();
        else if (workload != null) workload();
        else throw new ArgumentException("No workload: " + app);
    }

    void Run()
    {
        try {
            Execute();
            Close();
            if (expected != null)
                foreach (string key in expected.Keys.Except(observed.Keys)) Difference(key, "missing");
            var lines = observed.Select(x => "  " + Json.Serialize(x.Key) + ": " + Json.Serialize(x.Value));
            File.WriteAllText(Step + ".json", "{\n" + string.Join(",\n", lines) + "\n}\n");
            Log(app + " " + side + "  " + (observed.Count - 3) + " observations");
        } catch (Exception ex) {
            Difference("incomplete", ex.ToString());
            try { Screenshot(Step + ".error.png"); }
            catch (Exception e) { Log(e.Message); }
            try { Close(); }
            catch (Exception e) { Log(e.Message); }
        }
    }

    [STAThread]
    static void Main()
    {
        Directory.SetCurrentDirectory(AppDomain.CurrentDomain.BaseDirectory);
        try {
            guest = Json.Deserialize<Guest>(File.ReadAllText("versions.json"));
            if (Environment.MachineName != guest.Computer || Environment.UserName != guest.User)
                throw new InvalidOperationException("Wrong desktop");
            var culture = CultureInfo.GetCultureInfo(guest.Language);
            ui = Json.Deserialize<Dictionary<string, string>>(File.ReadAllText(@"ui\" + culture.TwoLetterISOLanguageName + ".json"));
            Thread.CurrentThread.CurrentCulture = CultureInfo.InvariantCulture;
            LogDesktop();
            settings = Json.Deserialize<Settings>(File.ReadAllText("settings.json"));
            if (settings.Apps == null || settings.Apps.Length == 0) throw new ArgumentException("No apps");
            if (settings.Program != null) {
                try { SystemBenchmark(); }
                catch {
                    if (guest.Computer == "WB-INSTALLATION") new Scenario("taskmgr", true).Screenshot(Output + "system.png");
                    throw;
                }
                return;
            }
            foreach (var name in settings.Apps.OrderBy(a => a == "taskmgr")) {
                if (settings.Mode == "bench") Benchmark(name);
                else new Scenario(name, settings.Mode != "test").Run();
            }
        } catch (Exception e) {
            Log(e.ToString(), true);
        } finally {
            File.WriteAllText(Output + "status.txt", failed ? "failed" : "passed");
            File.WriteAllText("done", "done");
        }
    }
}
