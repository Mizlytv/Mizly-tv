using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Text;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Windows.ApplicationModel;
using Windows.Storage;
using Windows.Storage.Streams;
using Windows.Web.Http;
using Windows.Web.Http.Filters;

namespace Mizly {
  /// <summary>Answers for the page's own address: the app's files, and /net?to=…, which asks a media server in the page's place.</summary>
  static class Files {
    static readonly HttpClient web = Client();
    static HttpClient Client() {
      var how = new HttpBaseProtocolFilter { AllowUI = false, AutomaticDecompression = true, CookieUsageBehavior = HttpCookieUsageBehavior.NoCookies };
      how.CacheControl.ReadBehavior = HttpCacheReadBehavior.NoCache; how.CacheControl.WriteBehavior = HttpCacheWriteBehavior.NoCache;
      return new HttpClient(how);
    }
    static readonly Dictionary<string, string> types = new Dictionary<string, string> { [".html"] = "text/html; charset=utf-8", [".js"] = "text/javascript; charset=utf-8", [".css"] = "text/css; charset=utf-8", [".svg"] = "image/svg+xml", [".wasm"] = "application/wasm", [".woff2"] = "font/woff2" };
    static readonly string[] skip = { "content-encoding", "content-length", "transfer-encoding", "connection", "set-cookie" };

    public static void Log(string s) { try { File.AppendAllText(Path.Combine(ApplicationData.Current.LocalFolder.Path, "log.txt"), DateTime.Now.ToString("ss.fff ") + s + "\r\n"); } catch (Exception) { } }   // TEMP
    public static async void Answer(CoreWebView2 core, CoreWebView2WebResourceRequestedEventArgs e) {
      var wait = e.GetDeferral();
      void Say(IRandomAccessStream data, int status, string headers) => e.Response = core.Environment.CreateWebResourceResponse(data, status, status < 400 ? "OK" : "Error", headers);
      try {
        var at = new Uri(e.Request.Uri); Log("ask " + e.Request.Method + " " + at.PathAndQuery.Substring(0, Math.Min(90, at.PathAndQuery.Length)));   // TEMP
        if (at.AbsolutePath == "/net") {
          var (bytes, status, headers) = await Fetch(e.Request, Uri.UnescapeDataString(at.Query.Substring("?to=".Length)));
          // shortcut: an answer is read whole before the page sees it. Fine for lists and pictures; films don't come this way.
          var data = new InMemoryRandomAccessStream();
          if (bytes != null) { await data.WriteAsync(bytes); data.Seek(0); }
          Log("say " + status);   // TEMP
          Say(data, status, headers);
        } else {
          var path = Path.Combine(Package.Current.InstalledLocation.Path, "www", at.AbsolutePath == "/" ? "index.html" : Uri.UnescapeDataString(at.AbsolutePath.TrimStart('/')).Replace('/', '\\'));
          if (path.Contains("..") || !File.Exists(path)) Say(null, 404, "");
          else Say(await (await StorageFile.GetFileFromPathAsync(path)).OpenReadAsync(), 200, "Content-Type: " + (types.TryGetValue(Path.GetExtension(path), out var type) ? type : "application/octet-stream") + "\r\nCache-Control: no-cache");
        }
      } catch (Exception x) { Log("wrong " + x.GetType() + " " + x.Message); Say(null, 502, ""); }
      finally { wait.Complete(); }
    }

    /// <summary>Uses the ways that say what went wrong instead of throwing: servers that don't answer are common here, because Mizly tries https first.</summary>
    static async Task<(IBuffer data, int status, string headers)> Fetch(CoreWebView2WebResourceRequest from, string to) {
      if (!Uri.TryCreate(to, UriKind.Absolute, out var address) || address.Scheme != "http" && address.Scheme != "https") return (null, 400, "");
      using (var ask = new HttpRequestMessage(new HttpMethod(from.Method), address)) {
        string type = null, body = null;
        foreach (var h in from.Headers) {
          var name = h.Key.ToLowerInvariant();
          if (name == "content-type") type = h.Value;
          else if (name == "x-mizly-body") body = h.Value;
          else if (name == "accept" || name == "authorization" || name == "range" || name.StartsWith("x-")) ask.Headers.TryAppendWithoutValidation(h.Key, h.Value);
        }
        if (body != null) {   // from src/outside.ts
          ask.Content = new HttpBufferContent(Convert.FromBase64String(body).AsBuffer());
          if (type != null) ask.Content.Headers.TryAppendWithoutValidation("Content-Type", type);
        }
        using (var got = await web.TrySendRequestAsync(ask)) {
          if (!got.Succeeded) return (null, 502, "");
          var answer = got.ResponseMessage; var whole = await answer.Content.TryReadAsBufferAsync();
          if (!whole.Succeeded) return (null, 502, "");
          var headers = new StringBuilder();
          foreach (var h in answer.Headers.Concat(answer.Content.Headers)) if (!skip.Contains(h.Key.ToLowerInvariant())) headers.Append(h.Key).Append(": ").Append(h.Value).Append("\r\n");
          return (whole.Value, (int)answer.StatusCode, headers.ToString().TrimEnd());
        }
      }
    }
  }
}
