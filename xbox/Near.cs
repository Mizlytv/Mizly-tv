using System;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Windows.Data.Json;

namespace Mizly {
  /// <summary>Asks the network at home which media servers are there. These are only hints: Mizly checks each one before it's shown. The Android app does the same in Near.kt, and finds Silo too.</summary>
  static class Near {
    public static async Task<JsonArray> Look() {
      var found = await Task.WhenAll(
        Ask(7359, "who is JellyfinServer?", (says, from) => new[] { ("jellyfin", Told(says)), ("jellyfin", $"http://{from}:8096") }),
        Ask(7359, "who is EmbyServer?", (says, from) => new[] { ("emby", Told(says)), ("emby", $"http://{from}:8096") }),
        Ask(32414, "M-SEARCH * HTTP/1.0\r\n\r\n", (says, from) => says.Contains("plex/media-server") ? new[] { ("plex", $"http://{from}:{Port(says)}") } : new (string, string)[0]));
      var all = new JsonArray();
      foreach (var (type, address) in found.SelectMany(f => f).Where(f => Regex.IsMatch(f.address, "^https?://[^\\s\"]{3,200}$")).Distinct())
        all.Add(new JsonObject { ["type"] = JsonValue.CreateStringValue(type), ["address"] = JsonValue.CreateStringValue(address) });
      return all;
    }
    static string Told(string says) => JsonObject.TryParse(says, out var o) ? o.GetNamedString("Address", "") : "";
    static string Port(string says) { var m = Regex.Match(says, "^Port: *(\\d+)", RegexOptions.Multiline | RegexOptions.IgnoreCase); return m.Success ? m.Groups[1].Value : "32400"; }

    static async Task<(string type, string address)[]> Ask(int port, string words, Func<string, IPAddress, (string, string)[]> read) {
      var all = new System.Collections.Generic.List<(string, string)>();
      try {
        using (var socket = new UdpClient(0) { EnableBroadcast = true }) {
          var data = Encoding.ASCII.GetBytes(words); var until = Task.Delay(2500);
          await socket.SendAsync(data, data.Length, new IPEndPoint(IPAddress.Broadcast, port));
          while (true) {
            var one = socket.ReceiveAsync();
            if (await Task.WhenAny(one, until) == until) { _ = one.ContinueWith(t => t.Exception); break; }
            all.AddRange(read(Encoding.UTF8.GetString(one.Result.Buffer), one.Result.RemoteEndPoint.Address));
          }
        }
      } catch (Exception) { }   // no network, or not allowed: then it finds nothing
      return all.ToArray();
    }
  }
}
