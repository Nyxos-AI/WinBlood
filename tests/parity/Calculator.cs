using System;
using System.Windows.Automation;
using System.Windows.Forms;

partial class Scenario
{
    void Calculator()
    {
        Launch();
        Wait("Standard", () => Control("Header").Current.Name.Contains("Standard"));
        var display = Control("CalculatorResults");
        var equals = Control("equalButton");
        See("keypad", new { equals = equals.Current.Name, enabled = equals.Current.IsEnabled,
            displayFocused = display.Current.HasKeyboardFocus,
            displayAboveKeys = display.Current.BoundingRectangle.Bottom <= equals.Current.BoundingRectangle.Top });
        foreach (var keys in new[] { "2+3*4=", "2+3*4==", "200+10%=", "98<+7=", "1/8=", "4/0=" })
            Calculate("standard", keys);
        See("error.clear", Control("clearButton").Current.IsEnabled);
        Key(Keys.Escape);
        Scientific();
        foreach (var keys in new[] { "2+3*4=", "5*6-18/3=", "123+45*6=" }) Calculate("scientific", keys);
    }

    void Scientific()
    {
        Key(Keys.Menu, Keys.D2);
        Wait("Scientific", () => Control("Header").Current.Name.Contains(ui["scientific"]));
        Control("CalculatorResults");
    }

    void Formula(string keys)
    {
        Key(Keys.Escape);
        Wait("Reset calculator", () => Display() == "0");
        foreach (var ch in keys) {
            switch (ch) {
                case '+': Key(Keys.Add); break;
                case '-': Key(Keys.Subtract); break;
                case '*': Key(Keys.Multiply); break;
                case '/': Key(Keys.Divide); break;
                case '%': Key(Keys.ShiftKey, Keys.D5); break;
                case '<': Key(Keys.Back); break;
                case '=':
                    var prior = Display();
                    Key(Keys.Enter);
                    Wait("Equals", () => Display() != prior);
                    break;
                default: Key(Keys.D0 + (ch - '0')); break;
            }
        }
    }

    string Display(AutomationElement display = null)
    {
        var prefix = ui["display"];
        var text = (display ?? Id("CalculatorResults")).Current.Name;
        return text.StartsWith(prefix) ? text.Substring(prefix.Length) : text;
    }

    void Calculate(string mode, string keys)
    {
        Formula(keys);
        Wait(keys, () => Id("CalculatorExpression").Current.Name.TrimEnd().EndsWith("=") ||
                         !Id("divideButton").Current.IsEnabled);
        See(mode + "." + keys, Display());
    }
}
