using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Text;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Windows.Storage;
using Windows.Storage.Streams;

namespace Mizly {
  /// <summary>Answers for the page's own address: the app's files, and /net?to=…, which asks a media server in the page's place.</summary>
  static class Files {
    static readonly HttpClient web = new HttpClient(new HttpClientHandler { UseCookies = false, AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate }) { Timeout = TimeSpan.FromSeconds(60) };
    static readonly Dictionary<string, string> types = new Dictionary<string, string> { [".html"] = "text/html; charset=utf-8", [".js"] = "text/javascript; charset=utf-8", [".css"] = "text/css; charset=utf-8", [".svg"] = "image/svg+xml", [".wasm"] = "application/wasm", [".woff2"] = "font/woff2" };
    static readonly string[] skip = { "content-encoding", "content-length", "transfer-encoding", "connection", "set-cookie" };

    public static void Log(string s) { try { File.AppendAllText(Path.Combine(ApplicationData.Current.LocalFolder.Path, "log.txt"), DateTime.Now.ToString("ss.fff ") + s + "\r\n"); } catch (Exception) { } }
    public static async void Answer(CoreWebView2 core, CoreWebView2WebResourceRequestedEventArgs e) {
      var wait = e.GetDeferral();
      CoreWebView2WebResourceResponse Say(IRandomAccessStream data, int status, string headers) => core.Environment.CreateWebResourceResponse(data, status, status < 400 ? "OK" : "Error", headers);
      try {
        var at = new Uri(e.Request.Uri); Log("ask " + e.Request.Method + " " + at.PathAndQuery.Substring(0, Math.Min(90, at.PathAndQuery.Length)));
        if (at.AbsolutePath == "/net") { var made = await Fetch(e.Request, Uri.UnescapeDataString(at.Query.Substring("?to=".Length)), Say); Log("set"); e.Response = made; Log("is set"); }
        else {
          var name = at.AbsolutePath == "/" ? "index.html" : Uri.UnescapeDataString(at.AbsolutePath.TrimStart('/')).Replace('/', '\\');
          var file = name.Contains("..") ? null : await StorageFile.GetFileFromApplicationUriAsync(new Uri("ms-appx:///www/" + name.Replace('\\', '/')));
          e.Response = Say(await file.OpenReadAsync(), 200, "Content-Type: " + (types.TryGetValue(Path.GetExtension(name), out var type) ? type : "application/octet-stream") + "\r\nCache-Control: no-cache");
        }
      } catch (Exception wrong) when (wrong is FileNotFoundException || wrong is NullReferenceException) { e.Response = Say(null, 404, ""); }
      catch (Exception x) { Log("wrong " + x.GetType() + " " + x.Message); e.Response = null; e.Response = Say(null, 502, ""); }
      finally { Log("complete"); wait.Complete(); Log("completed"); }
    }

    static async Task<CoreWebView2WebResourceResponse> Fetch(CoreWebView2WebResourceRequest from, string to, Func<IRandomAccessStream, int, string, CoreWebView2WebResourceResponse> say) {
      if (!Uri.TryCreate(to, UriKind.Absolute, out var address) || address.Scheme != "http" && address.Scheme != "https") return say(null, 400, "");
      using (var ask = new HttpRequestMessage(new HttpMethod(from.Method), address)) {
        string type = null, body = null;
        foreach (var h in from.Headers) {
          var name = h.Key.ToLowerInvariant();
          if (name == "content-type") type = h.Value;
          else if (name == "x-mizly-body") body = h.Value;
          else if (name == "accept" || name == "authorization" || name == "range" || name.StartsWith("x-")) ask.Headers.TryAddWithoutValidation(h.Key, h.Value);
        }
        if (body != null) {   // from src/outside.ts. Never touch from.Content: that takes the whole app down
          ask.Content = new ByteArrayContent(Convert.FromBase64String(body));
          if (type != null) ask.Content.Headers.TryAddWithoutValidation("Content-Type", type);
        }
        Log("send"); using (var got = await web.SendAsync(ask)) {
          // shortcut: an answer is read whole before the page sees it. Fine for lists and pictures; films don't come this way.
          Log("got " + got.StatusCode); var data = new InMemoryRandomAccessStream();
          await data.WriteAsync((await got.Content.ReadAsByteArrayAsync()).AsBuffer()); data.Seek(0);
          var headers = new StringBuilder();
          foreach (var h in got.Headers.Concat(got.Content.Headers)) if (!skip.Contains(h.Key.ToLowerInvariant())) headers.Append(h.Key).Append(": ").Append(string.Join(", ", h.Value)).Append("\r\n");
          Log("say " + data.Size + " " + headers.ToString().Replace("\r\n", " | ")); var made = say(data, (int)got.StatusCode, headers.ToString().TrimEnd()); Log("made"); got.Dispose(); Log("got gone"); return made;
        }
      }
    }
  }
}
