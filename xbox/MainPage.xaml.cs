using System;
using Microsoft.Web.WebView2.Core;
using Windows.ApplicationModel.Core;
using Windows.Data.Json;
using Windows.UI.ViewManagement;
using Windows.UI.Xaml;
using Windows.UI.Xaml.Controls;

namespace Mizly {
  /// <summary>Mizly's pages, with the film behind them. The pages say what they want as JSON with a "do", and hear back a "name" with "data", as in the Android app.</summary>
  public sealed partial class MainPage : Page {
    // Nothing listens at this address: Files answers. A localhost name may open servers without https at home, and counts as safe to the browser.
    const string Home = "http://mizly.localhost/";
    readonly Film film;
    readonly Pad pad;

    public MainPage() {
      InitializeComponent();
      film = new Film(Screen, Tell);
      pad = new Pad(Key, code => Tell("key", JsonValue.CreateNumberValue(code)));
      CoreApplication.EnteredBackground += (_, e) => film.Pause();
      Loaded += async (_, e) => {
        await Web.EnsureCoreWebView2Async();
        var core = Web.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsZoomControlEnabled = false;
        core.AddWebResourceRequestedFilter(Home + "*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += Files.Answer;
        core.WebMessageReceived += Hear;
        core.NavigationStarting += (_, go) => { if (!go.Uri.StartsWith(Home)) go.Cancel = true; };
        core.NewWindowRequested += (_, go) => go.Handled = true;
        core.PermissionRequested += (_, ask) => {   // servers at home are fine; Mizly wants nothing else
          switch (ask.PermissionKind) {
            case CoreWebView2PermissionKind.Camera: case CoreWebView2PermissionKind.Microphone: case CoreWebView2PermissionKind.Geolocation:
            case CoreWebView2PermissionKind.Notifications: case CoreWebView2PermissionKind.ClipboardRead: case CoreWebView2PermissionKind.OtherSensors:
              ask.State = CoreWebView2PermissionState.Deny; break;
            default: ask.State = CoreWebView2PermissionState.Allow; break;
          }
        };
        core.ProcessFailed += (_, what) => { film.Stop(); if (what.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) core.Reload(); };
        core.Navigate(Home + "index.html");
        Web.Focus(FocusState.Programmatic);
#if DEBUG
        Tested(core);
#endif
      };
    }

#if DEBUG
    /// <summary>For test/xbox-app.mjs: Windows lets nothing on the computer into an app, so the app asks the test what to do next. The app that people get doesn't have this.</summary>
    async void Tested(CoreWebView2 core) {
      using (var web = new System.Net.Http.HttpClient()) while (true) try {
        var next = JsonObject.Parse(await web.GetStringAsync("http://127.0.0.1:9333/next")); var said = "null";
        if (next.ContainsKey("key")) {
          var name = next.GetNamedString("key"); var code = (int)next.GetNamedNumber("code");
          Key(name, code, true, false); await System.Threading.Tasks.Task.Delay(40); Key(name, code, false, false);
        } else said = await core.ExecuteScriptAsync(next.GetNamedString("js"));
        await web.PostAsync("http://127.0.0.1:9333/said", new System.Net.Http.StringContent(said));
      } catch (Exception) { await System.Threading.Tasks.Task.Delay(500); }
    }
#endif

    void Tell(string name, IJsonValue data) {
      Files.Log("tell " + name + " " + data?.Stringify());   // TEMP
      if (Web.CoreWebView2 != null) Web.CoreWebView2.PostWebMessageAsJson(new JsonObject { ["name"] = JsonValue.CreateStringValue(name), ["data"] = data ?? JsonValue.CreateNullValue() }.Stringify());
    }

    /// <summary>A key as if from a keyboard, so the pages can't tell the difference.</summary>
    void Key(string name, int code, bool down, bool again) {
      if (Web.CoreWebView2 == null) return;
      if (name == "Enter" && typing) { if (down && !again) InputPane.GetForCurrentView().TryShow(); return; }
      var key = new JsonObject {
        ["type"] = JsonValue.CreateStringValue(down ? "keyDown" : "keyUp"), ["key"] = JsonValue.CreateStringValue(name), ["code"] = JsonValue.CreateStringValue(name),
        ["windowsVirtualKeyCode"] = JsonValue.CreateNumberValue(code), ["autoRepeat"] = JsonValue.CreateBooleanValue(again),
      };
      if (down && name == "Enter") key["text"] = JsonValue.CreateStringValue("\r");
      _ = Web.CoreWebView2.CallDevToolsProtocolMethodAsync("Input.dispatchKeyEvent", key.Stringify());
    }
    bool typing;

    async void Hear(CoreWebView2 core, CoreWebView2WebMessageReceivedEventArgs e) {
      if (!JsonObject.TryParse(e.TryGetWebMessageAsString(), out var o)) return;
      Files.Log("hear " + o.Stringify());   // TEMP
      switch (o.GetNamedString("do", "")) {
        case "typing": typing = o.GetNamedBoolean("on", false); break;
        case "leave": Application.Current.Exit(); break;
        case "near": Tell("near", await Near.Look()); break;
        case "stop": film.Stop(); break;
        case "set": film.Set(o.GetNamedString("name", ""), o.GetNamedNumber("value", 0)); break;
        case "load":
          var pick = o.GetNamedObject("pick", new JsonObject());
          film.Load(o.GetNamedString("url", ""), o.GetNamedNumber("start", 0), (int)pick.GetNamedNumber("audio", 0), (int)pick.GetNamedNumber("sub", 0));
          break;
      }
    }
  }
}
