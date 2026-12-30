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

    public static async void Answer(CoreWebView2 core, CoreWebView2WebResourceRequestedEventArgs e) {
      var wait = e.GetDeferral();
      CoreWebView2WebResourceResponse Say(IRandomAccessStream data, int status, string headers) => core.Environment.CreateWebResourceResponse(data, status, status < 400 ? "OK" : "Error", headers);
      try {
        var at = new Uri(e.Request.Uri);
        if (at.AbsolutePath == "/net") e.Response = await Fetch(e.Request, Uri.UnescapeDataString(at.Query.Substring("?to=".Length)), Say);
        else {
          var name = at.AbsolutePath == "/" ? "index.html" : Uri.UnescapeDataString(at.AbsolutePath.TrimStart('/')).Replace('/', '\\');
          var file = name.Contains("..") ? null : await StorageFile.GetFileFromApplicationUriAsync(new Uri("ms-appx:///www/" + name.Replace('\\', '/')));
          e.Response = Say(await file.OpenReadAsync(), 200, "Content-Type: " + (types.TryGetValue(Path.GetExtension(name), out var type) ? type : "application/octet-stream") + "\r\nCache-Control: no-cache");
        }
      } catch (Exception wrong) when (wrong is FileNotFoundException || wrong is NullReferenceException) { e.Response = Say(null, 404, ""); }
      catch (Exception) { e.Response = null; e.Response = Say(null, 502, ""); }
      finally { wait.Complete(); }
    }

    /// <summary>What the page sends along. It's read here, piece by piece: the web view's stream belongs to this thread, and handing it to another one takes the app down.</summary>
    static async Task<byte[]> Whole(IRandomAccessStream from) {
      using (var all = new MemoryStream()) while (true) {
        var part = await from.ReadAsync(new Windows.Storage.Streams.Buffer(65536), 65536, InputStreamOptions.None);
        if (part.Length == 0) return all.ToArray();
        var bytes = part.ToArray(); all.Write(bytes, 0, bytes.Length);
      }
    }

    static async Task<CoreWebView2WebResourceResponse> Fetch(CoreWebView2WebResourceRequest from, string to, Func<IRandomAccessStream, int, string, CoreWebView2WebResourceResponse> say) {
      if (!Uri.TryCreate(to, UriKind.Absolute, out var address) || address.Scheme != "http" && address.Scheme != "https") return say(null, 400, "");
      using (var ask = new HttpRequestMessage(new HttpMethod(from.Method), address)) {
        string type = null;
        foreach (var h in from.Headers) {
          var name = h.Key.ToLowerInvariant();
          if (name == "content-type") type = h.Value;
          else if (name == "accept" || name == "authorization" || name == "range" || name.StartsWith("x-")) ask.Headers.TryAddWithoutValidation(h.Key, h.Value);
        }
        if (from.Content != null) {
          ask.Content = new ByteArrayContent(await Whole(from.Content));
          if (type != null) ask.Content.Headers.TryAddWithoutValidation("Content-Type", type);
        }
        using (var got = await web.SendAsync(ask)) {
          // shortcut: an answer is read whole before the page sees it. Fine for lists and pictures; films don't come this way.
          var data = new InMemoryRandomAccessStream();
          await data.WriteAsync((await got.Content.ReadAsByteArrayAsync()).AsBuffer()); data.Seek(0);
          var headers = new StringBuilder();
          foreach (var h in got.Headers.Concat(got.Content.Headers)) if (!skip.Contains(h.Key.ToLowerInvariant())) headers.Append(h.Key).Append(": ").Append(string.Join(", ", h.Value)).Append("\r\n");
          return say(data, (int)got.StatusCode, headers.ToString().TrimEnd());
        }
      }
    }
  }
}
