using System;
using System.Diagnostics;
using System.Drawing;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;
using Rect = System.Windows.Rect;

partial class Scenario
{
    const string Play = "MTCPlayPauseButton.Play";
    const string Pause = "MTCPlayPauseButton.Pause";
    const string Skip = "MTCSkipForwardButton";
    const string Back = "MTCSkipBackwardButton";

    // Read the picture itself. A clock advancing over a black or stale frame must fail.
    static int Frame(Rect bounds)
    {
        var row = new Rect(bounds.X, bounds.Y + bounds.Height / 2, bounds.Width, 1);
        using (var b = Pixels(row)) {
            int value = 0;
            for (int i = 0; i < 12; i++) {
                Color c = b.GetPixel((2 * i + 1) * b.Width / 24, 0);
                if (i == 0) { if (c.G < 150 || c.R > 90) return -1; }
                else if (i == 11) { if (c.R < 150 || c.G > 90) return -1; }
                else if (c.G > 175) value |= 1 << (i - 1);
                else if (c.G > 95) return -1;
            }
            return value;
        }
    }

    // One implementation reports percent, the other seconds.
    double Seconds()
    {
        var range = (RangeValuePattern)Control("ProgressSlider").GetCurrentPattern(RangeValuePattern.Pattern);
        var position = range.Current;
        return 90 * (position.Value - position.Minimum) / (position.Maximum - position.Minimum);
    }

    void Movie()
    {
        Launch();
        Control("ProgressSlider");
        SizeMediaWindow();
        Key(Keys.ControlKey, Keys.O);
        var picker = FillDialog("Timeline.mp4");
        var opening = Stopwatch.StartNew();
        Chord(picker, Keys.Enter);
        Wait("Returning from Open", () => GetForegroundWindow() == window);
        Control(Pause);
        var bounds = root.Current.BoundingRectangle;
        Wait("Video playing", () => Frame(bounds) > 0);
        openUs = opening.Elapsed.Ticks / 10;
    }

    void Transport(string step, bool paused, int seconds = -1)
    {
        var bounds = root.Current.BoundingRectangle;
        if (seconds >= 0) Wait(step + " frame", () => Math.Abs(Frame(bounds) - seconds * 10) <= 10);
        if (!paused) Move(bounds); // Reveal the controls if they have faded out.
        var button = Control(paused ? Play : Pause);
        // A sample queued before pause can still be presented after the button flips.
        int start = Frame(bounds), end;
        double time;
        int attempts = 0;
        do {
            time = Seconds();
            Thread.Sleep(350);
            end = Frame(bounds);
            if (!paused || start == end || ++attempts == 4) break;
            start = end;
        } while (true);
        var motion = start < 0 || end < 0 ? "missing" : end == start ? "still" : end > start ? "playing" : "backwards";
        See(step, new { button = button.Current.Name, enabled = button.Current.IsEnabled,
            motion, aligned = Math.Abs(start / 10.0 - time) < 0.8 });
        if (paused && seconds >= 0) See(step + ".seconds", (int)Math.Round(start / 10.0));
    }

    void Jump(string step, string id, int delta)
    {
        var bounds = root.Current.BoundingRectangle;
        Move(bounds, delta < 0 ? 0.3 : 0.7);
        var target = Control(id).Current.BoundingRectangle;
        int from = Frame(bounds);
        Click(target);
        Transport(step, false, (int)Math.Round(from / 10.0) + delta);
    }

    Rect ProgressTrack()
    {
        var slider = Control("ProgressSlider").Current.BoundingRectangle;
        // The slider thumb's center stops short of both ends.
        slider.Inflate(-10 * scale, 0);
        return slider;
    }

    void MediaPlayer()
    {
        Movie();
        var button = Control(Pause);
        See("playButtonFocused", button.Current.HasKeyboardFocus);
        Transport("playing", false);
        Key(Keys.Space);
        Transport("paused", true);
        var slider = ProgressTrack();
        var middle = Control(Play).Current.BoundingRectangle;
        var forward = Control(Skip);
        var backward = Control(Back);
        See("controls", new { back = backward.Current.Name, forward = forward.Current.Name,
            backOnLeft = backward.Current.BoundingRectangle.Right < middle.Left,
            forwardOnRight = middle.Right < forward.Current.BoundingRectangle.Left });

        // Seeking past the end while paused keeps the last frame. Playing to the end rewinds.
        var bounds = root.Current.BoundingRectangle;
        Click(slider, 70.0 / 90);
        Wait("Seek near end", () => Math.Abs(Frame(bounds) - 700) <= 10);
        Click(forward.Current.BoundingRectangle);
        Wait("Last frame", () => Frame(bounds) == 899 && Id(Play) != null);
        Click(slider, 70.0 / 90);
        Wait("Seek back", () => Math.Abs(Frame(bounds) - 700) <= 10);
        Click(Control(Play).Current.BoundingRectangle);
        Wait("Resume from selection", () => { int frame = Frame(bounds); return frame > 710 && frame < 800; });
        Key(Keys.ControlKey, Keys.Right);
        Wait("Rewind on completion", () => Frame(bounds) == 0 && Id(Play) != null);

        Click(slider, 1.0 / 3);
        Transport("seek", true, 30);
        Click(Control(Skip).Current.BoundingRectangle);
        Transport("forward", true, 60);
        Click(Control(Back).Current.BoundingRectangle);
        Transport("back", true, 50);

        Move(slider, Seconds() / 90);
        Thread.Sleep(180);
        Mouse(true);
        Thread.Sleep(120);
        try {
            for (int i = 1; i <= 10; i++) {
                Move(slider, (50 - 2 * i) / 90.0);
                Thread.Sleep(30);
            }
            Thread.Sleep(400);
            int picture = Frame(bounds);
            See("drag.thumb", (int)Math.Round(Seconds()));
            See("drag", Math.Abs(picture - 300) <= 10 ? "preview" :
                        Math.Abs(picture - 500) <= 10 ? "held" : "missing");
        } finally { Mouse(false); }
        Transport("release", true, 30);
        Click(Control(Play).Current.BoundingRectangle);
        Transport("resume", false, 30);
        Jump("playing.back", Back, -10);
        Jump("playing.forward", Skip, 30);

        var before = root.Current.BoundingRectangle;
        PostMessage(window, 0x0112, 0xF002, 0); // SC_SIZE from the right
        Key(Keys.Left);
        Key(Keys.Enter);
        Wait("Resize " + app, () => root.Current.BoundingRectangle.Width != before.Width);
        var size = root.Current.BoundingRectangle.Size;
        Close();
        Launch();
        Wait("Restore " + size, () => root.Current.BoundingRectangle.Size == size);
        var again = Control("ProgressSlider");
        Thread.Sleep(500);
        See("reopen", new { canSeek = again.Current.IsEnabled, canPlay = Id(Play) != null, positionKept = Seconds() > 0 });
    }
}
