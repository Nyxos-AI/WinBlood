using System;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Automation;
using System.Windows.Forms;

partial class Scenario
{
    AutomationElement Items()
    {
        return Find(root, AutomationElement.ClassNameProperty, "UIItemsView");
    }

    AutomationElement[] Rows(int count)
    {
        AutomationElement[] rows = null;
        Wait("Folder with " + count + " items", () => {
            var list = Items();
            if (list == null) return false;
            rows = list.FindAll(TreeScope.Children, new PropertyCondition(
                AutomationElement.ControlTypeProperty, ControlType.ListItem)).Cast<AutomationElement>().ToArray();
            return rows.Length == count;
        });
        return rows;
    }

    AutomationElement FirstItem()
    {
        var list = Items();
        return list == null ? null : list.FindFirst(TreeScope.Children, new PropertyCondition(
            AutomationElement.ControlTypeProperty, ControlType.ListItem));
    }

    System.Windows.Rect SelectFirst()
    {
        var bounds = FirstItem().Current.BoundingRectangle;
        Click(bounds, 0.1);
        // Selection can replace the original row's automation provider.
        Wait("First selection", () => {
            var row = FirstItem();
            object pattern;
            return row != null && row.TryGetCurrentPattern(SelectionItemPattern.Pattern, out pattern) &&
                ((SelectionItemPattern)pattern).Current.IsSelected;
        });
        return bounds;
    }

    [DllImport("user32.dll")] static extern bool IsClipboardFormatAvailable(uint format);
    [DllImport("user32.dll")] static extern bool OpenClipboard(IntPtr owner);
    [DllImport("user32.dll")] static extern bool CloseClipboard();
    [DllImport("user32.dll")] static extern IntPtr GetClipboardData(uint format);
    [DllImport("kernel32.dll")] static extern IntPtr GlobalLock(IntPtr block);
    [DllImport("kernel32.dll")] static extern bool GlobalUnlock(IntPtr block);
    [DllImport("kernel32.dll")] static extern UIntPtr GlobalSize(IntPtr block);

    // Read CF_HDROP once. Asking DragQueryFile for every index repeatedly
    // walks the same prefix of a 100,000-item list.
    static string[] CopiedFiles()
    {
        // The STA can own the previous OLE clipboard object. Process the
        // change notification before checking whether the sender released it.
        Application.DoEvents();
        const uint fileDrop = 15;
        // Avoid locking the clipboard while Explorer is still preparing its list.
        if (!IsClipboardFormatAvailable(fileDrop) || !OpenClipboard(IntPtr.Zero)) return null;
        try {
            var block = GetClipboardData(fileDrop);
            if (block == IntPtr.Zero) return null;
            int size = checked((int)GlobalSize(block).ToUInt64());
            var p = GlobalLock(block);
            if (p == IntPtr.Zero) return null;
            try {
                if (size < 24 || Marshal.ReadInt32(p, 16) == 0) throw new InvalidDataException("Expected Unicode DROPFILES");
                int offset = Marshal.ReadInt32(p);
                if (offset < 20 || offset > size - 4 || offset % 2 != 0) throw new InvalidDataException("Invalid list offset");
                string paths = Marshal.PtrToStringUni(p + offset, (size - offset) / 2);
                int end = paths.IndexOf("\0\0", StringComparison.Ordinal);
                if (end < 0) throw new InvalidDataException("Incomplete list");
                return paths.Substring(0, end).Split('\0');
            } finally { GlobalUnlock(block); }
        } finally { CloseClipboard(); }
    }

    void Explorer()
    {
        var dir = Path.GetFullPath("Inbox");
        var archive = Directory.CreateDirectory(dir + @"\Archive").FullName;
        foreach (var n in new[] { 10, 2, 1 }) File.WriteAllText(dir + @"\file" + n + ".txt", "test" + n);
        File.WriteAllText(archive + @"\note.txt", "note");
        Launch(dir);
        var rows = Rows(4);
        See("order", rows.Select(r => r.Current.Name).ToArray());
        var back = Control("backButton");
        See("back", new { name = back.Current.Name, enabled = back.Current.IsEnabled });
        SelectFirst();
        Key(Keys.Enter);
        See("inside", new { item = Rows(1)[0].Current.Name, canGoBack = Control("backButton").Current.IsEnabled });
        Key(Keys.Menu, Keys.Left);
        Rows(4);
        See("canGoForward", Control("forwardButton").Current.IsEnabled);
        Key(Keys.Home);
        Key(Keys.Down);
        Key(Keys.Down);
        Wait("File selection", () => AutomationElement.FocusedElement.Current.Name == "file2");
        var selected = AutomationElement.FocusedElement;
        var selection = (SelectionItemPattern)selected.GetCurrentPattern(SelectionItemPattern.Pattern);
        See("selection", new { focused = selected.Current.Name, selected = selection.Current.IsSelected });
        Key(Keys.F2);
        Wait("Rename", () => AutomationElement.FocusedElement.Current.ControlType == ControlType.Edit);
        Clipboard.SetText("renamed");
        Key(Keys.ControlKey, Keys.V);
        Key(Keys.Enter);
        var renamed = dir + @"\renamed.txt";
        Wait("Committed rename", () => File.Exists(renamed) && !File.Exists(dir + @"\file2.txt"));
        See("renamed", Encoding.UTF8.GetString(ReadOutput(renamed)));
        Clipboard.Clear();
        Key(Keys.ControlKey, Keys.C);
        string[] paths = null;
        Wait("Copy", () => (paths = CopiedFiles()) != null);
        See("copied", paths.Select(Path.GetFileName).ToArray());
        Key(Keys.Menu, Keys.Right);
        Rows(1);
        Key(Keys.ControlKey, Keys.V);
        var copy = archive + @"\renamed.txt";
        See("pasted", new { text = Encoding.UTF8.GetString(ReadOutput(copy)), sourcePresent = File.Exists(renamed), items = Rows(2).Length });

        // Cross a service page and a folder boundary. Verify the actual
        // selection, since a duplicate can hide a missing result in a count.
        var nested = Directory.CreateDirectory(Path.Combine(archive, "More")).FullName;
        var expectedPaths = Enumerable.Range(0, 300).Select(i =>
            Path.Combine(i % 2 == 0 ? archive : nested, "OrchidThread" + i + ".txt")).ToArray();
        foreach (var path in expectedPaths) File.WriteAllText(path, "sample");
        File.WriteAllText(Path.Combine(nested, "prefixOrchidThread.txt"), "sample");
        Key(Keys.ControlKey, Keys.F);
        Wait("Search box", () => AutomationElement.FocusedElement.Current.ControlType == ControlType.Edit);
        Clipboard.SetText("OrchidThread");
        Key(Keys.ControlKey, Keys.V);
        Key(Keys.Enter);
        Wait("Search results", () => {
            var count = Id("PropertyValue");
            return count != null && new string(count.Current.Name.Where(char.IsDigit).ToArray()) == "300" && FirstItem() != null;
        });
        SelectFirst();
        Clipboard.Clear();
        Key(Keys.ControlKey, Keys.A);
        Key(Keys.ControlKey, Keys.C);
        Wait("Copy search results", () => (paths = CopiedFiles()) != null);
        See("search", new { count = paths.Length, complete = paths.Length == expectedPaths.Length &&
            !expectedPaths.Except(paths, StringComparer.OrdinalIgnoreCase).Any() });
    }
}
