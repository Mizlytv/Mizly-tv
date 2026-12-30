using System;
using System.Collections.Generic;
using Windows.Gaming.Input;
using Windows.UI.Xaml;

namespace Mizly {
  /// <summary>The controller, and the Xbox media remote, as the arrows, OK and Back that Mizly's pages know from TVs.</summary>
  class Pad {
    static readonly (RequiredUINavigationButtons button, string key, int code)[] keys = {
      (RequiredUINavigationButtons.Up, "ArrowUp", 38), (RequiredUINavigationButtons.Down, "ArrowDown", 40), (RequiredUINavigationButtons.Left, "ArrowLeft", 37),
      (RequiredUINavigationButtons.Right, "ArrowRight", 39), (RequiredUINavigationButtons.Accept, "Enter", 13),
    };
    const int Back = 461, PlayPause = 10252, Rewind = 412, Forward = 417;   // as in src/keys.ts
    readonly Dictionary<string, DateTime> next = new Dictionary<string, DateTime>();   // held keys, and when each repeats
    readonly DispatcherTimer look = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(16) };
    RequiredUINavigationButtons before;
    OptionalUINavigationButtons beforeToo;

    public Pad(Action<string, int, bool, bool> key, Action<int> press) {
      look.Tick += (_, e) => {
        RequiredUINavigationButtons now = 0; OptionalUINavigationButtons too = 0;
        foreach (var one in UINavigationController.UINavigationControllers) { var reading = one.GetCurrentReading(); now |= reading.RequiredButtons; too |= reading.OptionalButtons; }
        foreach (var (button, name, code) in keys) {
          if (!now.HasFlag(button)) { if (next.Remove(name)) key(name, code, false, false); }
          else if (!next.TryGetValue(name, out var at)) { next[name] = DateTime.UtcNow.AddMilliseconds(450); key(name, code, true, false); }
          else if (DateTime.UtcNow >= at) { next[name] = DateTime.UtcNow.AddMilliseconds(110); key(name, code, true, true); }
        }
        if (now.HasFlag(RequiredUINavigationButtons.Cancel) && !before.HasFlag(RequiredUINavigationButtons.Cancel)) press(Back);
        if (now.HasFlag(RequiredUINavigationButtons.Menu) && !before.HasFlag(RequiredUINavigationButtons.Menu)) press(PlayPause);
        if (too.HasFlag(OptionalUINavigationButtons.PageLeft) && !beforeToo.HasFlag(OptionalUINavigationButtons.PageLeft)) press(Rewind);
        if (too.HasFlag(OptionalUINavigationButtons.PageRight) && !beforeToo.HasFlag(OptionalUINavigationButtons.PageRight)) press(Forward);
        before = now; beforeToo = too;
      };
      look.Start();
    }
  }
}
